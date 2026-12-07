'use client';
/**
 * Briques du CMS de /espace-admin : champ image (adresse ou envoi via POST /vendeur/images), éditeur de contenu avec
 * aperçu (même rendu que la vitrine), bloc « Référencement SEO / GEO » avec baguettes magiques (IA), liste des
 * versions avec restauration, conversions de dates.
 */
import React, { useRef, useState } from 'react';
import { Button, Form, Input, Popconfirm, Segmented, Switch, Tooltip, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import ContenuCms, { AIDE_BALISAGE } from '~/zayado/ContenuCms';
import { date } from '../commun';

export const OPTIONS_STATUT = [
    { value: 'brouillon', label: 'Brouillon' },
    { value: 'publie', label: 'Publié' },
    { value: 'archive', label: 'Archivé' },
];

/** ISO → valeur d'un <input type="datetime-local"> (heure locale), et l'inverse. */
export function versLocal(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const versIso = (local) => (local ? new Date(local).toISOString() : null);

const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];

/** Champ contrôlé (value / onChange) : adresse d'image, envoi d'un fichier JPG/PNG/WebP de 5 Mo au plus, vignette. */
export function ChampImage({ id, value, onChange, testid = 'champ-image', placeholder = 'https://… ou envoyez une image' }) {
    const fichier = useRef(null);
    const [envoi, setEnvoi] = useState(false);
    const choisir = (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        if (!TYPES_IMAGE.includes(f.type)) return message.error('Format accepté : JPG, PNG ou WebP.');
        if (f.size > 5 * 1024 * 1024) return message.error('Image trop lourde (5 Mo maximum).');
        const lecteur = new FileReader();
        lecteur.onload = async () => {
            setEnvoi(true);
            try {
                const r = await call('/vendeur/images', 'POST', { data: lecteur.result, mime: f.type });
                onChange?.(r.url);
                message.success('Image envoyée.');
            } catch (err) {
                message.error(err.message);
            } finally {
                setEnvoi(false);
            }
        };
        lecteur.readAsDataURL(f);
    };
    return (
        <div className="zy-cms-image" data-testid={testid}>
            {value ? <img src={value} alt="" className="zy-cms-image__apercu" /> : null}
            <div className="zy-cms-image__champs">
                <Input id={id} value={value || ''} onChange={(e) => onChange?.(e.target.value)} placeholder={placeholder} allowClear />
                <Button onClick={() => fichier.current?.click()} loading={envoi} icon={<i className="icon-upload" />}>
                    Envoyer
                </Button>
                <input ref={fichier} type="file" accept={TYPES_IMAGE.join(',')} hidden onChange={choisir} />
            </div>
        </div>
    );
}

/** Zone de rédaction (contrôlée) avec onglet Aperçu rendu comme sur la vitrine. */
export function EditeurContenu({ id, value, onChange, lignes = 16, desactive, testid = 'editeur-contenu' }) {
    const [vue, setVue] = useState('ecrire');
    return (
        <div className="zy-cms-editeur" data-testid={testid}>
            <Segmented
                size="small"
                value={vue}
                onChange={setVue}
                options={[
                    { value: 'ecrire', label: 'Rédiger' },
                    { value: 'apercu', label: 'Aperçu' },
                ]}
                data-testid={`${testid}-vue`}
            />
            {vue === 'ecrire' ? (
                <>
                    <Input.TextArea id={id} rows={lignes} value={value || ''} onChange={(e) => onChange?.(e.target.value)} disabled={desactive} data-testid={`${testid}-texte`} />
                    <small className="zy-cms-aide">{AIDE_BALISAGE}</small>
                </>
            ) : (
                <div className="zy-cms-apercu" data-testid={`${testid}-apercu`}>
                    {(value || '').trim() ? <ContenuCms texte={value} /> : <p className="zy-admin-vide">Rien à afficher.</p>}
                </div>
            )}
        </div>
    );
}

/** Historique des versions : chaque enregistrement en crée une ; « Restaurer » remet son contenu (et crée une version). */
export function Versions({ items, chemin, surRestauration }) {
    const [envoi, setEnvoi] = useState('');
    if (!items?.length) return <p className="zy-admin-vide">Aucune version.</p>;
    const restaurer = async (v) => {
        setEnvoi(v.id);
        try {
            const r = await call(`${chemin}/versions/${v.id}/restaurer`, 'POST');
            message.success(`Version ${v.numero} restaurée.`);
            surRestauration?.(r);
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi('');
        }
    };
    return (
        <ul className="zy-admin-journal" data-testid="liste-versions">
            {items.map((v, i) => (
                <li key={v.id} className="zy-cms-version">
                    <div>
                        <strong>Version {v.numero}</strong> <span>· {v.note || 'Enregistrement'}</span>
                        {i === 0 ? <span className="zy-statut success" style={{ marginLeft: 8 }}>Actuelle</span> : null}
                        <small>
                            {date(v.le, true)}
                            {v.auteur ? ` · ${v.auteur}` : ''}
                            {v.titre ? ` · « ${v.titre} »` : ''}
                        </small>
                    </div>
                    {i > 0 ? (
                        <Popconfirm title={`Restaurer la version ${v.numero} ?`} description="Le contenu actuel reste dans l'historique." okText="Restaurer" cancelText="Annuler" onConfirm={() => restaurer(v)}>
                            <Button size="small" loading={envoi === v.id} data-testid={`restaurer-${v.numero}`}>
                                Restaurer
                            </Button>
                        </Popconfirm>
                    ) : null}
                </li>
            ))}
        </ul>
    );
}

/** Exécute un appel d'API avec message de succès / d'erreur ; renvoie la réponse ou null. */
export async function agir(promesse, succes) {
    try {
        const r = await promesse;
        if (succes) message.success(succes);
        return r;
    } catch (e) {
        message.error(e.message);
        return null;
    }
}

/** Valeurs vides du bloc SEO / GEO (formulaires de page et d'article). */
export const SEO_VIDE = { seo_titre: '', seo_description: '', seo_mots_cles: '', seo_image: '', seo_indexer: true, geo_resume: '', geo_faq: [] };

const CHAMPS_IA = ['seo_titre', 'seo_description', 'seo_mots_cles', 'geo_resume', 'geo_faq'];

/** Longueur conseillée d'un champ : vert dans la cible, orange en dehors. */
function Jauge({ valeur, min, max }) {
    const n = (valeur || '').length;
    const ok = n >= min && n <= max;
    return (
        <small className={`zy-seo-jauge ${n === 0 ? '' : ok ? 'ok' : 'hors'}`}>
            {n} caractère{n > 1 ? 's' : ''} · conseillé {min} à {max}
        </small>
    );
}

/**
 * Bloc « Référencement SEO / GEO » d'un formulaire antd (page ou article). Chaque baguette demande à l'IA
 * (POST /admin/marketplace/cms/ia/seo, à partir du titre et du contenu en cours) et remplit son champ ;
 * « Tout remplir » remplit tout le bloc. Rien n'est enregistré avant « Enregistrer ».
 */
export function BlocSeoGeo({ form, type, adresseDeBase = '/', surChangement }) {
    const [envoi, setEnvoi] = useState('');
    const valeurs = Form.useWatch((v) => v, form) || {};
    const proposer = async (champs) => {
        const v = form.getFieldsValue(true);
        setEnvoi(champs.length > 1 ? 'tout' : champs[0]);
        try {
            const r = await call('/admin/marketplace/cms/ia/seo', 'POST', {
                type, titre: v.titre || '', resume: v.resume || '', contenu: v.contenu || '', adresse: v.slug || '',
            });
            const maj = Object.fromEntries(champs.filter((c) => r[c] !== undefined && (c !== 'geo_faq' || r[c].length)).map((c) => [c, r[c]]));
            form.setFieldsValue(maj);
            surChangement?.();
            message.success(champs.length > 1 ? 'Référencement proposé par l’IA : relisez puis enregistrez.' : 'Proposition de l’IA insérée.');
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi('');
        }
    };
    const baguette = (champ, libelle) => (
        <Tooltip title={`${libelle} : proposition de l'IA à partir du contenu`}>
            <Button size="small" type="text" className="zy-baguette" loading={envoi === champ} disabled={!!envoi && envoi !== champ}
                onClick={() => proposer([champ])} data-testid={`ia-${champ}`} aria-label={`Remplir « ${libelle} » avec l'IA`}>
                {envoi === champ ? null : <i className="icon-magic-wand" />}
            </Button>
        </Tooltip>
    );
    const etiquette = (texte, champ) => (
        <span className="zy-seo-etiquette">
            {texte} {baguette(champ, texte)}
        </span>
    );
    const adresse = `${adresseDeBase.replace(/\/$/, '')}/${valeurs.slug || '…'}`;
    return (
        <div className="zy-seo" data-testid="bloc-seo-geo">
            <div className="zy-seo__entete">
                <p>
                    <strong>SEO</strong> : apparaître et donner envie de cliquer dans Google. <strong>GEO</strong> : être repris
                    et cité par les assistants IA (ChatGPT, Perplexity, Gemini, Google AI Overviews).
                </p>
                <Button type="primary" ghost loading={envoi === 'tout'} disabled={!!envoi && envoi !== 'tout'} onClick={() => proposer(CHAMPS_IA)}
                    icon={envoi === 'tout' ? null : <i className="icon-magic-wand" />} data-testid="ia-tout">
                    Tout remplir avec l&apos;IA
                </Button>
            </div>

            <div className="zy-seo__apercu" data-testid="apercu-google">
                <small>Aperçu dans Google</small>
                <span className="zy-seo__apercu-url">{adresse}</span>
                <span className="zy-seo__apercu-titre">{valeurs.seo_titre || valeurs.titre || 'Titre de la page'}</span>
                <span className="zy-seo__apercu-desc">{valeurs.seo_description || valeurs.resume || 'La description apparaît ici.'}</span>
            </div>

            <h5>Moteurs de recherche (SEO)</h5>
            <Form.Item name="seo_titre" label={etiquette('Titre pour les moteurs', 'seo_titre')} extra={<Jauge valeur={valeurs.seo_titre} min={30} max={60} />}>
                <Input maxLength={255} placeholder="Laissez vide pour reprendre le titre" data-testid="seo-titre" />
            </Form.Item>
            <Form.Item name="seo_description" label={etiquette('Description pour les moteurs', 'seo_description')} extra={<Jauge valeur={valeurs.seo_description} min={120} max={155} />}>
                <Input.TextArea rows={2} maxLength={500} data-testid="seo-description" />
            </Form.Item>
            <Form.Item name="seo_mots_cles" label={etiquette('Mots-clés', 'seo_mots_cles')} extra="Expressions recherchées, séparées par des virgules.">
                <Input maxLength={255} data-testid="seo-mots-cles" />
            </Form.Item>
            <Form.Item name="seo_image" label="Image de partage (réseaux sociaux)" extra="1200 × 630 conseillé. Vide : image de l'article ou image Zayado.">
                <ChampImage testid="seo-image" />
            </Form.Item>
            <Form.Item name="seo_indexer" label="Indexation" valuePropName="checked">
                <Switch checkedChildren="Visible dans les moteurs" unCheckedChildren="Masquée (noindex)" data-testid="seo-indexer" />
            </Form.Item>

            <h5>Assistants IA (GEO)</h5>
            <Form.Item name="geo_resume" label={etiquette('En bref', 'geo_resume')}
                extra="2 à 4 phrases qui répondent directement à la question du lecteur. Affiché en tête de la page et repris tel quel par les IA.">
                <Input.TextArea rows={3} maxLength={2000} showCount data-testid="geo-resume" />
            </Form.Item>
            <div className="zy-seo-etiquette zy-seo__faq-titre">Questions fréquentes {baguette('geo_faq', 'Questions fréquentes')}</div>
            <small className="zy-cms-aide" style={{ marginBottom: 10 }}>Affichées en bas de la page et publiées en données structurées FAQPage.</small>
            <Form.List name="geo_faq">
                {(lignes, { add, remove }) => (
                    <div data-testid="geo-faq">
                        {lignes.map(({ key, name }) => (
                            <div key={key} className="zy-seo__faq">
                                <Form.Item name={[name, 'question']} rules={[{ required: true, message: 'Question manquante' }]}>
                                    <Input placeholder="Question" maxLength={300} />
                                </Form.Item>
                                <Form.Item name={[name, 'reponse']} rules={[{ required: true, message: 'Réponse manquante' }]}>
                                    <Input.TextArea placeholder="Réponse" rows={2} maxLength={2000} />
                                </Form.Item>
                                <Button size="small" danger type="text" onClick={() => { remove(name); surChangement?.(); }}>Retirer</Button>
                            </div>
                        ))}
                        {lignes.length < 12 ? (
                            <Button size="small" onClick={() => { add({ question: '', reponse: '' }); surChangement?.(); }} data-testid="geo-faq-ajouter">
                                <i className="icon-plus" /> Ajouter une question
                            </Button>
                        ) : null}
                    </div>
                )}
            </Form.List>
        </div>
    );
}
