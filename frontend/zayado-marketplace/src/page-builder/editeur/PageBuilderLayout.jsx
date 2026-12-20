'use client';
/**
 * Espace de travail du Page Builder (/page-builder?cle=…) : barre supérieure, bibliothèque et navigateur à gauche,
 * Canvas au centre, réglages à droite. Données : document visuel du Builder (brouillon / publié, révision, verrou),
 * jamais les données de la rubrique Pages (lues ici, en lecture seule, pour l'affichage).
 *
 * Enregistrement : manuel (bouton, Ctrl+S) et automatique (toutes les 20 s s'il y a des modifications). Conflits :
 * révision envoyée à chaque enregistrement ; le serveur refuse (409) si un autre administrateur a enregistré entre-temps :
 * recharger ou écraser, au choix. Présence : signal toutes les minutes (un autre éditeur est signalé).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Alert, Button, Modal, Spin, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { RACINE, inserer, majNoeud, majReglages, nouvelleSection, position, trouver } from '../noyau/arbre';
import { valeur } from '../noyau/css';
import useEditeur from './useEditeur';
import { ContexteEditeur, ajouterApresSelection, commandes, deposer as deposerObjet } from './operations';
import { finirGlisser, objetGlisse } from './glisser';
import BuilderCanvas from './BuilderCanvas';
import PageBuilderToolbar from './PageBuilderToolbar';
import WidgetLibrary from './WidgetLibrary';
import Navigateur from './Navigateur';
import WidgetSettingsPanel from './WidgetSettingsPanel';
import ParametresPage from './ParametresPage';
import MenuContextuel from './MenuContextuel';
import TemplateLibrary from './TemplateLibrary';
import PageHistory from './PageHistory';
import PublishManager, { confirmerArchivage, revalider } from './PublishManager';
import ParametresSite from './ParametresSite';
import PopupLogo from './PopupLogo';
import { moduleApercu } from './modulesApercu';
import { documentAccueilZayado } from '../templates/accueilZayado';

const AUTO_MS = 20000;
const PRESENCE_MS = 60000;
const API = '/admin/marketplace/builder';
const url = (cle) => `${API}/documents/${encodeURIComponent(cle)}`;

const champSaisie = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

export default function PageBuilderLayout() {
    const router = useRouter();
    const params = useSearchParams();
    // Par défaut : l'accueil Zayado (« / »). L'accueil de la Marketplace (/marketplace) garde la clé vitrine:accueil.
    const cle = params.get('cle') || 'vitrine:zayado';
    const ed = useEditeur();
    const { etat } = ed;
    const doc = etat.doc;

    const [info, setInfo] = useState(null);
    const [erreur, setErreur] = useState('');
    const [pages, setPages] = useState(null);
    const [modeles, setModeles] = useState([]);
    const [site, setSite] = useState({});
    const [infoSite, setInfoSite] = useState(null);
    const [enCours, setEnCours] = useState(false);
    const [conflit, setConflit] = useState(null);
    const [autreEditeur, setAutreEditeur] = useState('');
    const [cibleDepot, setCibleDepot] = useState(null);
    const [glisse, setGlisse] = useState(false);
    const [menu, setMenu] = useState(null);
    const [panneau, setPanneau] = useState('widgets');
    const [apercu, setApercu] = useState(false);
    const [pleinEcran, setPleinEcran] = useState(false);
    const [fenetre, setFenetre] = useState('');
    const [zoneSite, setZoneSite] = useState('entete');
    const [templateChoisi, setTemplateChoisi] = useState(undefined);

    const infoRef = useRef(null);
    infoRef.current = info;
    const cibleRef = useRef(null);
    const iframeDoc = useRef(null);
    const survolActuel = useRef(null);
    const enCoursRef = useRef(false);
    const modifieRef = useRef(false);
    modifieRef.current = etat.modifie;
    const templateRef = useRef(undefined);
    templateRef.current = templateChoisi;

    // ── Chargement ──
    const charger = useCallback(async () => {
        setErreur('');
        setInfo(null);
        try {
            const d = await call(url(cle));
            // Accueil Zayado jamais enregistré : on part du contenu affiché sur la vitrine (modifiable puis publiable).
            ed.charger((!d.existe || d.par_defaut) && cle === 'vitrine:zayado' ? documentAccueilZayado() : d.contenu);
            setInfo(d);
            setTemplateChoisi(undefined);
            setAutreEditeur(d.autre_editeur || '');
        } catch (e) {
            setErreur(e.message);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cle]);
    useEffect(() => {
        charger();
    }, [charger]);
    useEffect(() => {
        call(`${API}/pages`).then(setPages).catch(() => null);
        call(`${API}/modeles`).then((r) => setModeles(r.items)).catch(() => null);
        call(url('site')).then((d) => {
            setSite(d.contenu || {});
            setInfoSite({ ...d, modifie: false });
        }).catch(() => null);
    }, []);

    // ── Enregistrement ──
    const enregistrer = useCallback(async ({ auto = false, silencieux = false, forcer = false } = {}) => {
        const i = infoRef.current;
        if (!i || enCoursRef.current) return null;
        if (!modifieRef.current && !forcer && templateRef.current === undefined && i.existe) return i;
        enCoursRef.current = true;
        setEnCours(true);
        const envoye = ed.docRef.current;
        try {
            const d = await call(url(i.cle), 'PUT', { contenu: envoye, revision: i.revision, auto, forcer, template_id: templateRef.current });
            setInfo(d);
            setTemplateChoisi(undefined);
            // Le serveur assainit le document : s'il a retiré quelque chose, l'éditeur affiche sa version.
            if (ed.docRef.current === envoye && JSON.stringify(d.contenu) !== JSON.stringify(envoye)) {
                ed.charger(d.contenu);
                if (!silencieux) message.info('Certains réglages non autorisés ont été retirés par le serveur.');
            } else ed.enregistre(envoye);
            if (!silencieux) message.success('Brouillon enregistré.');
            return d;
        } catch (e) {
            if (e.status === 409 && /Conflit/.test(e.message)) setConflit(e.message);
            else if (!auto || e.status !== 0) message.error(e.message);
            return null;
        } finally {
            enCoursRef.current = false;
            setEnCours(false);
        }
    }, [ed]);

    useEffect(() => {
        const t = setInterval(() => {
            if (modifieRef.current && !conflit) enregistrer({ auto: true, silencieux: true });
        }, AUTO_MS);
        return () => clearInterval(t);
    }, [enregistrer, conflit]);

    useEffect(() => {
        if (!info?.cle) return undefined;
        const signal = () => call(`${url(info.cle)}/verrou`, 'POST').then((r) => {
            setAutreEditeur(r.autre_editeur || '');
            const i = infoRef.current;
            if (i && r.revision > i.revision && !enCoursRef.current) {
                setConflit(`${r.maj_par || 'Un autre administrateur'} a enregistré cette page (révision ${r.revision}, la vôtre : ${i.revision}).`);
            }
        }).catch(() => null);
        signal();
        const t = setInterval(signal, PRESENCE_MS);
        return () => clearInterval(t);
    }, [info?.cle]);

    useEffect(() => {
        const avant = (e) => {
            if (!modifieRef.current) return;
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', avant);
        return () => window.removeEventListener('beforeunload', avant);
    }, []);

    // ── Opérations sur le document ──
    const selectionner = ed.selectionner;
    const appliquer = ed.appliquer;
    const enregistrerModele = useCallback((n) => {
        let nom = '';
        Modal.confirm({
            title: 'Enregistrer comme modèle',
            content: <input className="ant-input" autoFocus placeholder="Nom du modèle" maxLength={160} onChange={(e) => { nom = e.target.value; }} data-testid="zbe-nom-modele" />,
            okText: 'Enregistrer', cancelText: 'Annuler',
            onOk: async () => {
                if (nom.trim().length < 2) {
                    message.warning('Donnez un nom au modèle (2 caractères au moins).');
                    throw new Error('nom');
                }
                try {
                    const m = await call(`${API}/modeles`, 'POST', { nom: nom.trim(), noeud: n });
                    setModeles((l) => [m, ...l]);
                    message.success('Modèle enregistré : retrouvez-le dans « Mes modèles ».');
                } catch (e) {
                    message.error(e.message);
                }
            },
        });
    }, []);
    const cmd = useMemo(() => commandes({ appliquer, docRef: ed.docRef, selectionner, copier: ed.copier, lirePressePapiers: ed.lirePressePapiers, enregistrerModele }),
        [appliquer, ed.docRef, selectionner, ed.copier, ed.lirePressePapiers, enregistrerModele]);

    const proposer = useCallback((c) => {
        const avant = cibleRef.current;
        if (avant && c && avant.parentId === c.parentId && avant.index === c.index && avant.ancre === c.ancre && avant.cote === c.cote) return;
        cibleRef.current = c;
        setCibleDepot(c);
    }, []);
    const finGlisser = useCallback(() => {
        cibleRef.current = null;
        setCibleDepot(null);
        setGlisse(false);
    }, []);
    const deposer = useCallback(() => {
        const r = deposerObjet(ed.docRef.current, objetGlisse(), cibleRef.current);
        finirGlisser();
        finGlisser();
        if (r) appliquer(r.doc, { selection: r.id });
    }, [appliquer, ed.docRef, finGlisser]);
    const deposerA = useCallback((objet, c) => {
        const r = deposerObjet(ed.docRef.current, objet, c);
        if (r) appliquer(r.doc, { selection: r.id });
    }, [appliquer, ed.docRef]);
    const ajouterObjet = useCallback((objet) => {
        const r = ajouterApresSelection(ed.docRef.current, etat.selection, objet);
        appliquer(r.doc, { selection: r.id });
    }, [appliquer, ed.docRef, etat.selection]);
    const ajouterSection = useCallback((cols) => {
        const s = nouvelleSection(cols.length, null, cols);
        const d = ed.docRef.current;
        const sel = etat.selection ? trouver(d, etat.selection) : null;
        const racineSel = sel ? position(d, sel.id) : null;
        let index = (d.sections || []).length;
        if (sel && racineSel) {
            let x = sel;
            let p = racineSel;
            while (p && p.parentId !== RACINE) {
                x = trouver(d, p.parentId);
                p = position(d, x.id);
            }
            if (p) index = p.index + 1;
        }
        appliquer(inserer(d, RACINE, index, s), { selection: s.id });
    }, [appliquer, ed.docRef, etat.selection]);
    const ajouterColonne = useCallback((sid) => {
        appliquer((d) => majNoeud(d, sid, (s) => {
            const n = (s.children || []).length + 1;
            if (n > 6) {
                message.info('Six colonnes au plus par section.');
                return s;
            }
            const largeur = Math.round(10000 / n) / 100;
            const cols = (s.children || []).map((c) => ({ ...c, settings: { ...c.settings, style: { ...(c.settings?.style || {}), largeur: { ...(typeof c.settings?.style?.largeur === 'object' ? c.settings.style.largeur : {}), d: largeur } } } }));
            const nouvelle = nouvelleSection(1, null, [largeur]).children[0];
            return { ...s, children: [...cols, nouvelle] };
        }));
    }, [appliquer]);
    const majLargeurs = useCallback((a, b, la, lb) => {
        const ap = etat.appareil;
        const regler = (n, l) => {
            const v = n.settings?.style?.largeur;
            const base = v && typeof v === 'object' ? { ...v } : v !== undefined ? { d: v } : {};
            base[ap] = l;
            return { ...n, settings: { ...n.settings, style: { ...(n.settings?.style || {}), largeur: base } } };
        };
        appliquer((d) => majNoeud(majNoeud(d, a, (n) => regler(n, la)), b, (n) => regler(n, lb)), { fusion: `largeur-${a}` });
    }, [appliquer, etat.appareil]);
    const majReglage = useCallback((id, onglet, k, v) => {
        appliquer((d) => majReglages(d, id, onglet, k, v), { fusion: `${id}-${onglet}-${k}` });
    }, [appliquer]);
    const majReglagesPage = useCallback((k, v) => {
        appliquer((d) => {
            const settings = { ...(d.settings || {}), [k]: v };
            if (v === undefined || v === '' || v === false) delete settings[k];
            return { ...d, settings };
        }, { fusion: `page-${k}` });
    }, [appliquer]);
    const horizontal = useCallback((id) => {
        const d = ed.docRef.current;
        const p = position(d, id);
        if (!p || p.parentType !== 'conteneur') return false;
        const parent = trouver(d, p.parentId);
        const c = parent?.settings?.contenu || {};
        if (c.mode === 'grille') return true;
        return (valeur(c.direction, etat.appareil) || 'row') === 'row';
    }, [ed.docRef, etat.appareil]);
    const setSurvol = useCallback((id) => {
        if (survolActuel.current === id) return;
        const dd = iframeDoc.current;
        if (dd) {
            dd.querySelectorAll('.zbe-survol').forEach((x) => x.classList.remove('zbe-survol'));
            if (id) dd.querySelector(`[data-zb-id="${id}"]`)?.classList.add('zbe-survol');
        }
        survolActuel.current = id;
    }, []);
    const ouvrirMenu = useCallback((m) => {
        const f = iframeDoc.current?.defaultView?.frameElement;
        const r = f ? f.getBoundingClientRect() : { left: 0, top: 0 };
        setMenu({ ...m, x: m.x + r.left, y: m.y + r.top });
    }, []);

    // Sélection d'un nœud : ouverture du panneau de réglages et défilement jusqu'à l'élément.
    useEffect(() => {
        if (!etat.selection || !iframeDoc.current) return;
        const el = iframeDoc.current.querySelector(`[data-zb-id="${etat.selection}"]`);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const h = iframeDoc.current.defaultView.innerHeight;
        if (r.top < 0 || r.top > h - 40) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, [etat.selection]);

    const valeurContexte = useMemo(() => ({
        selection: etat.selection, appareil: etat.appareil, cibleDepot, glisse, docRef: ed.docRef,
        selectionner, setSurvol, ouvrirMenu, proposer, deposer, deposerA, setGlisse, finGlisser, cmd, horizontal,
        ajouterColonne, ajouterSection, ajouterObjet, majLargeurs, majReglage, majReglagesPage, setAppareil: ed.setAppareil,
        ouvrirBibliotheque: () => setPanneau('widgets'), trouver: (id) => trouver(ed.docRef.current, id), lirePressePapiers: ed.lirePressePapiers,
        annuler: ed.annuler, retablir: ed.retablir, peutAnnuler: ed.peutAnnuler, peutRetablir: ed.peutRetablir,
    }), [etat.selection, etat.appareil, cibleDepot, glisse, ed, selectionner, setSurvol, ouvrirMenu, proposer, deposer, deposerA, finGlisser, cmd, horizontal,
        ajouterColonne, ajouterSection, ajouterObjet, majLargeurs, majReglage, majReglagesPage]);

    // ── Raccourcis clavier (fenêtre de l'éditeur et iframe du Canvas) ──
    const clavierRef = useRef(null);
    clavierRef.current = (e) => {
        const mod = e.ctrlKey || e.metaKey;
        const k = e.key.toLowerCase();
        if (mod && k === 's') {
            e.preventDefault();
            enregistrer({});
            return;
        }
        if (champSaisie(e.target) || fenetre) return;
        const sel = etat.selection;
        if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); ed.annuler(); } else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); ed.retablir(); } else if (mod && k === 'd' && sel) { e.preventDefault(); cmd.dupliquer(sel); } else if (mod && k === 'c' && sel) { cmd.copier(sel); } else if (mod && k === 'v') { cmd.coller(sel); } else if ((k === 'delete' || k === 'backspace') && sel) { e.preventDefault(); cmd.supprimer(sel); } else if (k === 'escape') { setMenu(null); selectionner(null); }
    };
    useEffect(() => {
        const f = (e) => clavierRef.current?.(e);
        window.addEventListener('keydown', f);
        return () => window.removeEventListener('keydown', f);
    }, []);
    const surDocument = useCallback((d) => {
        iframeDoc.current = d;
        d.addEventListener('keydown', (e) => clavierRef.current?.(e));
    }, []);

    // ── Paramètres du site ──
    const majSite = useCallback((s) => {
        setSite(s);
        setInfoSite((i) => ({ ...(i || {}), modifie: true }));
    }, []);
    const enregistrerSite = async (silencieux = false) => {
        try {
            const d = await call(url('site'), 'PUT', { contenu: site, revision: infoSite?.revision || 0 });
            setInfoSite({ ...d, modifie: false });
            setSite(d.contenu);
            if (!silencieux) message.success('Paramètres du site enregistrés (brouillon).');
            return d;
        } catch (e) {
            message.error(e.message);
            return null;
        }
    };
    // Restauration des paramètres par défaut (Paramètres du site › Restauration) : la confirmation est demandée
    // par l'onglet ; le serveur l'exige aussi. L'état précédent reste dans l'historique des versions.
    const restaurer = async (cible) => {
        try {
            const d = await call(`${url(cible)}/reinitialiser`, 'POST', { confirme: true });
            if (cible === 'site') {
                setSite(d.contenu || {});
                setInfoSite({ ...d, modifie: false });
            } else if (cible === cle) {
                await charger();
            }
            call(`${API}/pages`).then(setPages).catch(() => null);
            await revalider();
            message.success(cible === 'site' ? 'Paramètres du site restaurés.' : 'Page restaurée à ses paramètres d’origine.');
            return true;
        } catch (e) {
            message.error(e.message);
            return false;
        }
    };
    const publierSite = () => Modal.confirm({
        title: 'Publier les paramètres du site ?',
        content: 'Logo de la Marketplace, barre d’annonce, pied de page et réseaux sociaux s’appliquent à toutes les pages de la vitrine.',
        okText: 'Publier', cancelText: 'Annuler',
        onOk: async () => {
            const d = infoSite?.modifie || !infoSite?.existe ? await enregistrerSite(true) : infoSite;
            if (!d) return;
            try {
                const p = await call(`${url('site')}/publier`, 'POST', { revision: d.revision });
                setInfoSite({ ...p, modifie: false });
                await revalider();
                message.success('Paramètres du site publiés.');
            } catch (e) {
                message.error(e.message);
            }
        },
    });

    // ── Divers ──
    const changerPage = async (nouvelle) => {
        if (nouvelle === cle) return;
        if (etat.modifie) {
            const ok = await enregistrer({ silencieux: true });
            if (!ok) return;
        }
        router.push(`/page-builder?cle=${encodeURIComponent(nouvelle)}`);
    };
    const appliquerTemplate = (d, id) => {
        appliquer(d, { selection: null });
        setTemplateChoisi(id);
    };
    const resoudreConflit = async (choix) => {
        setConflit(null);
        if (choix === 'recharger') await charger();
        if (choix === 'ecraser') await enregistrer({ forcer: true });
    };

    const moduleCanvas = useMemo(() => moduleApercu(info?.cle || cle, info?.page), [cle, info?.cle, info?.page]);
    const contexte = useMemo(() => ({
        edition: !apercu, appareil: etat.appareil, cle, page: info?.page, nomPage: info?.nom, module: moduleCanvas.rendu, nomModule: moduleCanvas.nom,
    }), [apercu, etat.appareil, cle, info?.page, info?.nom, moduleCanvas]);

    if (erreur) {
        return (
            <div className="zbe-erreur">
                <Alert type="error" showIcon title="Page Builder indisponible" description={erreur}
                    action={<Button onClick={() => router.push('/espace-admin/page-builder')}>Retour à la liste</Button>} />
            </div>
        );
    }
    if (!info) return <div className="zbe-chargement"><Spin size="large" /><p>Chargement du Page Builder…</p></div>;

    const infoUi = { ...info, templateId: info.template_id };
    return (
        <ContexteEditeur.Provider value={valeurContexte}>
            <div className={`zbe-espace${pleinEcran ? ' zbe-espace--plein' : ''}${apercu ? ' zbe-espace--apercu' : ''}${glisse ? ' zbe-espace--glisse' : ''}`} data-testid="zbe-espace">
                <PageBuilderToolbar info={info} pages={pages} changerPage={changerPage} site={site} ed={{ ...ed, appareil: etat.appareil, selectionner }}
                    modifie={etat.modifie || templateChoisi !== undefined} enCours={enCours} ouvrir={setFenetre} enregistrer={enregistrer}
                    apercu={apercu} setApercu={setApercu} pleinEcran={pleinEcran} setPleinEcran={setPleinEcran}
                    archiver={() => confirmerArchivage(info, (d) => { setInfo(d); ed.enregistre(ed.docRef.current); })} />
                {autreEditeur ? (
                    <Alert type="warning" showIcon banner title={`${autreEditeur} modifie aussi cette page en ce moment : vos enregistrements seront comparés pour éviter d’écraser son travail.`} />
                ) : null}
                {info.type === 'template' ? <Alert type="info" banner showIcon title="Vous modifiez la configuration d’un template : aucune page de la vitrine n’est concernée." /> : null}
                <div className="zbe-corps">
                    {!pleinEcran && !apercu ? (
                        <aside className="zbe-gauche">
                            <div className="zbe-gauche__onglets">
                                <button type="button" className={panneau === 'widgets' ? 'actif' : ''} onClick={() => setPanneau('widgets')} data-testid="zbe-panneau-widgets"><i className="icon-grid" /> Éléments</button>
                                <button type="button" className={panneau === 'navigateur' ? 'actif' : ''} onClick={() => setPanneau('navigateur')} data-testid="zbe-panneau-navigateur"><i className="icon-list" /> Navigateur</button>
                            </div>
                            {panneau === 'widgets' ? (
                                <WidgetLibrary ed={valeurContexte} doc={doc} exigences={{ ...info.exigences, ...(cle === 'vitrine:accueil' ? { 'systeme-module': 1 } : {}) }} modeles={modeles}
                                    supprimerModele={async (id) => {
                                        try {
                                            await call(`${API}/modeles/${id}`, 'DELETE');
                                            setModeles((l) => l.filter((m) => m.id !== id));
                                        } catch (e) {
                                            message.error(e.message);
                                        }
                                    }} />
                            ) : <Navigateur ed={valeurContexte} doc={doc} />}
                        </aside>
                    ) : null}
                    <section className="zbe-centre">
                        <BuilderCanvas doc={doc} contexte={contexte} site={site} ouvrirSite={(z) => { setZoneSite(z); setFenetre('site'); }} surDocument={surDocument} pleinEcran={pleinEcran} apercu={apercu} />
                    </section>
                    {!pleinEcran && !apercu ? (
                        <aside className="zbe-droite">
                            <WidgetSettingsPanel ed={valeurContexte} doc={doc} contexte={{ cle, page: info.page }}
                                parametresPage={<ParametresPage ed={valeurContexte} doc={doc} info={info} />} />
                        </aside>
                    ) : null}
                </div>
                <MenuContextuel menu={menu} fermer={() => setMenu(null)} ed={valeurContexte} doc={doc} />
                <TemplateLibrary ouvert={fenetre === 'templates'} fermer={() => setFenetre('')} info={infoUi} docActuel={doc} appliquer={appliquerTemplate} contexte={contexte} />
                <PageHistory ouvert={fenetre === 'historique'} fermer={() => setFenetre('')} cle={info.cle} docActuel={doc} contexte={contexte}
                    surRestauration={(d) => { setInfo(d); appliquer(d.contenu, { selection: null }); ed.enregistre(d.contenu); }} />
                <PublishManager ouvert={fenetre === 'publier'} fermer={() => setFenetre('')} info={info} doc={doc} enregistrer={enregistrer}
                    surPublication={(d) => setInfo(d)} />
                <ParametresSite ouvert={fenetre === 'site'} fermer={() => setFenetre('')} site={site} majSite={majSite} infoSite={infoSite} zone={zoneSite}
                    enregistrer={() => enregistrerSite()} publier={publierSite} ouvrirLogo={() => setFenetre('logo')}
                    pages={pages} pageCourante={cle} restaurer={restaurer} />
                <PopupLogo ouvert={fenetre === 'logo'} fermer={() => setFenetre('')} site={site} majSite={majSite} />
                <Modal open={!!conflit} title="Conflit de modification" closable={false} maskClosable={false} footer={[
                    <Button key="a" onClick={() => setConflit(null)}>Plus tard</Button>,
                    <Button key="r" onClick={() => resoudreConflit('recharger')} data-testid="zbe-conflit-recharger">Recharger sa version</Button>,
                    <Button key="e" danger type="primary" onClick={() => resoudreConflit('ecraser')} data-testid="zbe-conflit-ecraser">Écraser avec ma version</Button>,
                ]}>
                    <p data-testid="zbe-conflit">{conflit}</p>
                    <p className="zbe-note">« Recharger » abandonne vos modifications non enregistrées ; « Écraser » remplace le brouillon de l’autre administrateur (son travail reste dans l’historique).</p>
                </Modal>
            </div>
        </ContexteEditeur.Provider>
    );
}

