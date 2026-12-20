'use client';
/**
 * Paramètres du site (document « site », brouillon et publication à part de chaque page) : logo de la Marketplace,
 * barre d'annonce de l'en-tête, modèle et informations du pied de page, réseaux sociaux, préréglages Martfury.
 * Les changements s'affichent aussitôt dans le Canvas ; la vitrine ne les voit qu'après « Publier les paramètres ».
 */
import React from 'react';
import { Button, Drawer, Modal, Select, Space, Tabs, Tag } from 'antd';
import { RESEAUX } from '../rendu/Site';
import { TEMPLATES_SITE } from '../templates';
import { Controle } from './Controles';
import { STATUTS } from './PublishManager';
import { menuAPlat } from '~/zayado/navigation';

// Menu principal de la vitrine (2026-12-19) : liste à plat ; un « Sous-menu » se range sous le lien principal qui le précède.
const MENU = {
    cle: 'menu', libelle: 'Liens du menu', type: 'liste', titreElement: (x) => `${x.niveau === 'sous-menu' ? '↳ ' : ''}${x.texte || ''}`,
    aide: 'Un lien « Sous-menu » s’affiche sous le lien principal qui le précède. Liens : /page, /#ancre ou https://…',
    champs: [
        { cle: 'texte', libelle: 'Texte', type: 'texte' },
        { cle: 'lien', libelle: 'Lien', type: 'lien' },
        { cle: 'niveau', libelle: 'Niveau', type: 'choix', options: [{ value: 'principal', label: 'Lien principal' }, { value: 'sous-menu', label: 'Sous-menu' }] },
    ],
};

const ANNONCE = [
    { cle: 'actif', libelle: 'Afficher la barre d’annonce', type: 'interrupteur' },
    { cle: 'texte', libelle: 'Texte', type: 'texte', max: 160 },
    { cle: 'lien', libelle: 'Lien', type: 'lien' },
    { cle: 'couleur_fond', libelle: 'Couleur de fond', type: 'couleur' },
    { cle: 'couleur_texte', libelle: 'Couleur du texte', type: 'couleur' },
];
// Pied de page (2026-12-20) : affichage, modèle, logo, présentation et contact, menus, couleurs, newsletter.
const OPTIONS_MODELE = [
    { value: '', label: 'Complet (d’origine)' }, { value: 'complet', label: 'Complet' }, { value: 'simple', label: 'Simple (Martfury Default)' },
    { value: 'minimal', label: 'Minimal (une ligne)' }, { value: 'colonnes', label: 'Colonnes (logo, menus, newsletter)' },
    { value: 'centre', label: 'Centré' }, { value: 'compact', label: 'Compact (une bande)' }, { value: 'marque', label: 'Marque (bandeau + colonnes)' },
];
const PIED_SECTIONS = [
    {
        titre: 'Affichage', aide: 'Masquer le pied de page le retire de toutes les pages (une page peut aussi le masquer dans ses propres réglages).',
        controles: [
            { cle: 'afficher', libelle: 'Afficher le pied de page', type: 'interrupteur', defaut: true },
            { cle: 'modele', libelle: 'Modèle de pied de page', type: 'choix', options: OPTIONS_MODELE },
        ],
    },
    {
        titre: 'Logo', aide: 'Modèles Colonnes, Centré, Compact et Marque. Téléversez une image ou collez son adresse.',
        controles: [
            { cle: 'logo_afficher', libelle: 'Afficher le logo', type: 'interrupteur', defaut: true },
            { cle: 'logo', libelle: 'Image du logo', type: 'image' },
            { cle: 'logo_largeur', libelle: 'Largeur (px)', type: 'nombre', min: 32, max: 320 },
            { cle: 'logo_alt', libelle: 'Texte alternatif', type: 'texte', max: 120 },
        ],
    },
    {
        titre: 'Présentation et contact',
        controles: [
            { cle: 'presentation', libelle: 'Texte de présentation', type: 'zone', max: 400 },
            { cle: 'texte_contact', libelle: 'Titre « Nous contacter »', type: 'texte' },
            { cle: 'email', libelle: 'E-mail de contact', type: 'texte' },
            { cle: 'telephone', libelle: 'Téléphone', type: 'texte' },
            { cle: 'adresse', libelle: 'Adresse', type: 'texte' },
            { cle: 'copyright', libelle: 'Mention de copyright', type: 'texte', aide: 'Vide : « © année Zayado. Tous droits réservés. »' },
        ],
    },
    {
        titre: 'Menus du pied de page', aide: 'Un « Titre de colonne » ouvre une nouvelle colonne ; les liens qui suivent s’y rangent. Flèches pour réordonner. Liens : /page, /#ancre ou https://…',
        controles: [
            {
                cle: 'menus', libelle: 'Titres et liens', type: 'liste', titreElement: (x) => `${x.niveau === 'titre' ? '▸ ' : '   '}${x.texte || ''}`,
                champs: [
                    { cle: 'niveau', libelle: 'Type', type: 'choix', options: [{ value: 'lien', label: 'Lien' }, { value: 'titre', label: 'Titre de colonne' }] },
                    { cle: 'texte', libelle: 'Texte', type: 'texte' },
                    { cle: 'lien', libelle: 'Lien (pour un lien)', type: 'lien' },
                ],
            },
            { cle: 'liens', libelle: 'Liens du modèle « Minimal »', type: 'liste', champs: [{ cle: 'texte', libelle: 'Texte', type: 'texte' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }], titreElement: (x) => x.texte },
        ],
    },
    {
        titre: 'Couleurs', aide: 'S’appliquent à tous les modèles, d’origine compris. Vide : couleur du thème.',
        controles: [
            { cle: 'couleur_fond', libelle: 'Arrière-plan', type: 'couleur' },
            { cle: 'couleur_texte', libelle: 'Texte', type: 'couleur' },
            { cle: 'couleur_titres', libelle: 'Titres', type: 'couleur' },
            { cle: 'couleur_liens', libelle: 'Liens', type: 'couleur' },
            { cle: 'couleur_liens_survol', libelle: 'Liens au survol', type: 'couleur' },
            { cle: 'couleur_bouton_fond', libelle: 'Bouton (fond)', type: 'couleur' },
            { cle: 'couleur_bouton_texte', libelle: 'Bouton (texte)', type: 'couleur' },
            { cle: 'couleur_bordure', libelle: 'Séparateurs', type: 'couleur' },
        ],
    },
    {
        titre: 'Newsletter', aide: 'Les inscriptions arrivent dans les prospects (source « newsletter:pied-de-page »).',
        controles: [
            { cle: 'newsletter_actif', libelle: 'Afficher le formulaire d’inscription', type: 'interrupteur' },
            { cle: 'newsletter_titre', libelle: 'Titre', type: 'texte', max: 120 },
            { cle: 'newsletter_texte', libelle: 'Texte', type: 'zone', max: 300 },
            { cle: 'newsletter_placeholder', libelle: 'Texte du champ', type: 'texte', max: 80 },
            { cle: 'newsletter_bouton', libelle: 'Texte du bouton', type: 'texte', max: 40 },
            { cle: 'newsletter_merci', libelle: 'Message de remerciement', type: 'texte', max: 160 },
        ],
    },
];
const COULEURS_PIED = ['couleur_fond', 'couleur_texte', 'couleur_titres', 'couleur_liens', 'couleur_liens_survol', 'couleur_bouton_fond', 'couleur_bouton_texte', 'couleur_bordure'];

// Modèles prêts à l'emploi : disposition + palette (les menus, logo et textes déjà saisis sont conservés).
const PRESETS_PIED = [
    { id: 'nuit', nom: 'Colonnes · bleu nuit', modele: 'colonnes', couleurs: { couleur_fond: '#0D1F38', couleur_texte: '#CFD8E6', couleur_titres: '#FFFFFF', couleur_liens: '#DEC2A3', couleur_liens_survol: '#FFFFFF', couleur_bouton_fond: '#DEC2A3', couleur_bouton_texte: '#0D1F38', couleur_bordure: '#2E4A6B' } },
    { id: 'ivoire', nom: 'Centré · ivoire', modele: 'centre', couleurs: { couleur_fond: '#FDFCF8', couleur_texte: '#2E4A6B', couleur_titres: '#0D1F38', couleur_liens: '#0D1F38', couleur_liens_survol: '#D6A64F', couleur_bouton_fond: '#0D1F38', couleur_bouton_texte: '#FFFFFF', couleur_bordure: '#E6E1D6' } },
    { id: 'compact', nom: 'Compact · pierre', modele: 'compact', couleurs: { couleur_fond: '#F6F5F2', couleur_texte: '#2E4A6B', couleur_titres: '#0D1F38', couleur_liens: '#0D1F38', couleur_liens_survol: '#D6A64F', couleur_bouton_fond: '#0D1F38', couleur_bouton_texte: '#FFFFFF', couleur_bordure: '#E1DED6' } },
    { id: 'marque', nom: 'Marque · champagne', modele: 'marque', couleurs: { couleur_fond: '#16304F', couleur_texte: '#DCE3EE', couleur_titres: '#DEC2A3', couleur_liens: '#FFFFFF', couleur_liens_survol: '#DEC2A3', couleur_bouton_fond: '#DEC2A3', couleur_bouton_texte: '#0D1F38', couleur_bordure: '#2E4A6B' }, newsletter: true },
    { id: 'origine', nom: 'Complet d’origine', modele: '', couleurs: {} },
];

/** Onglet « Restauration des paramètres par défaut » : une page OU l'ensemble des paramètres du site. */
function Restauration({ pages, pageCourante, restaurer }) {
    const options = [
        ...((pages?.vitrine || []).map((v) => ({ value: `vitrine:${v.id}`, label: `${v.titre} (${v.adresse})`, modifie: !!v.builder_statut }))),
        ...((pages?.pages || []).map((p) => ({ value: `page:${p.id}`, label: `${p.titre} (/${p.slug})`, modifie: !!p.builder_statut }))),
    ];
    const [choix, setChoix] = React.useState(options.some((o) => o.value === pageCourante) ? pageCourante : undefined);
    const nomChoix = options.find((o) => o.value === choix)?.label || '';
    const confirmer = (cible) => Modal.confirm({
        title: cible === 'site' ? 'Restaurer les paramètres du site ?' : `Restaurer « ${nomChoix} » ?`,
        width: 520,
        content: cible === 'site' ? (
            <div data-testid="zbe-restaurer-site-detail">
                <p>Seront remis à leur configuration d’origine, sur toutes les pages : logos, menu principal, barre d’annonce,
                    pied de page (modèle, logo, menus, couleurs, newsletter, coordonnées), réseaux sociaux.</p>
                <p>Les pages et leur contenu ne changent pas. L’ancien réglage reste dans l’historique des versions.</p>
            </div>
        ) : (
            <div data-testid="zbe-restaurer-page-detail">
                <p>La mise en page de cette page (sections, blocs, textes, images et réglages de la page) est retirée : la page
                    reprend son affichage d’origine, en ligne immédiatement.</p>
                <p>Les autres pages et les paramètres du site ne changent pas. L’ancienne mise en page reste dans l’historique des versions.</p>
            </div>
        ),
        okText: 'Restaurer', okButtonProps: { danger: true }, cancelText: 'Annuler',
        onOk: () => restaurer(cible),
    });
    return (
        <div data-testid="zbe-restauration">
            <h5 className="zbe-sous-titre">Restaurer les paramètres d’une page</h5>
            <p className="zbe-note">Réinitialise uniquement la page choisie, sans toucher aux autres.</p>
            <Select style={{ width: '100%' }} placeholder="Choisir une page" value={choix} onChange={setChoix} options={options} showSearch optionFilterProp="label" data-testid="zbe-restaurer-choix" />
            <Button danger block style={{ marginTop: 8 }} disabled={!choix} onClick={() => confirmer(choix)} data-testid="zbe-restaurer-page">Restaurer cette page</Button>
            <h5 className="zbe-sous-titre" style={{ marginTop: 24 }}>Restaurer les paramètres du site</h5>
            <p className="zbe-note">Rétablit tous les paramètres globaux (en-tête, pied de page, logos, réseaux) à leur configuration par défaut.</p>
            <Button danger block onClick={() => confirmer('site')} data-testid="zbe-restaurer-site">Restaurer les paramètres du site</Button>
        </div>
    );
}

export default function ParametresSite({ ouvert, fermer, site, majSite, infoSite, enregistrer, publier, ouvrirLogo, zone, pages, pageCourante, restaurer }) {
    const s = site || {};
    const annonce = s.entete?.annonce || {};
    const pied = s.pied || {};
    const reseaux = s.reseaux || {};
    const majAnnonce = (k, v) => majSite({ ...s, entete: { ...(s.entete || {}), annonce: { ...annonce, [k]: v } } });
    const majPied = (k, v) => majSite({ ...s, pied: { ...pied, [k]: v } });
    const majReseau = (k, v) => majSite({ ...s, reseaux: { ...reseaux, [k]: v } });
    const statut = STATUTS[infoSite?.statut] || STATUTS.brouillon;
    return (
        <Drawer rootClassName="zbe-drawer" open={ouvert} onClose={fermer} size={460} title={<span>Paramètres du site <Tag color={statut.couleur}>{infoSite?.existe ? statut.libelle : 'Réglages d’origine'}</Tag></span>}
            destroyOnHidden
            footer={(
                <Space>
                    <Button onClick={enregistrer} disabled={!infoSite?.modifie} data-testid="zbe-site-enregistrer">Enregistrer le brouillon</Button>
                    <Button type="primary" onClick={publier} data-testid="zbe-site-publier">Publier les paramètres</Button>
                </Space>
            )}>
            <div data-testid="zbe-parametres-site">
                <Tabs defaultActiveKey={zone === 'pied' ? 'pied' : 'entete'} size="small" items={[
                    {
                        key: 'entete', label: 'En-tête',
                        children: (
                            <>
                                <div className="zbe-controle">
                                    <div className="zbe-controle__libelle"><label>Logos</label></div>
                                    <Button block onClick={ouvrirLogo} icon={<i className="icon-picture" />}>Modifier les logos (App et Marketplace)</Button>
                                </div>
                                <h5 className="zbe-sous-titre">Menu principal</h5>
                                <Controle controle={MENU} valeurs={{ menu: s.entete?.menu?.length ? s.entete.menu : menuAPlat() }} appareil="d"
                                    onChange={(k, v) => majSite({ ...s, entete: { ...(s.entete || {}), menu: v } })} />
                                <h5 className="zbe-sous-titre">Barre d’annonce</h5>
                                {ANNONCE.map((c) => <Controle key={c.cle} controle={c} valeurs={annonce} appareil="d" onChange={majAnnonce} />)}
                                <p className="zbe-note">L’en-tête (recherche, panier, compte, rayons) reste celui de Zayado : ses fonctions ne se modifient pas ici.</p>
                            </>
                        ),
                    },
                    {
                        key: 'pied', label: 'Pied de page',
                        children: (
                            <div data-testid="zbe-pied-editeur">
                                <h5 className="zbe-sous-titre">Modèles de pied de page</h5>
                                <div className="zbe-presets-pied">
                                    {PRESETS_PIED.map((t) => (
                                        <button key={t.id} type="button" className={`zbe-preset-pied${(pied.modele || '') === t.modele ? ' is-actif' : ''}`} data-testid={`zbe-pied-preset-${t.id}`}
                                            onClick={() => majSite({ ...s, pied: { ...pied, modele: t.modele, ...Object.fromEntries(COULEURS_PIED.map((k) => [k, t.couleurs[k] || ''])), ...(t.newsletter ? { newsletter_actif: true } : {}) } })}>
                                            <span className="zbe-preset-pied__apercu" style={{ background: t.couleurs.couleur_fond || '#fff', borderColor: t.couleurs.couleur_bordure || '#ddd' }}>
                                                <i style={{ background: t.couleurs.couleur_titres || '#333' }} /><i style={{ background: t.couleurs.couleur_liens || '#666' }} /><i style={{ background: t.couleurs.couleur_bouton_fond || '#999' }} />
                                            </span>
                                            {t.nom}
                                        </button>
                                    ))}
                                </div>
                                {PIED_SECTIONS.map((sec) => (
                                    <section key={sec.titre}>
                                        <h5 className="zbe-sous-titre">{sec.titre}</h5>
                                        {sec.aide ? <p className="zbe-note">{sec.aide}</p> : null}
                                        {sec.controles.map((c) => <Controle key={c.cle} controle={c} valeurs={pied} appareil="d" onChange={majPied} />)}
                                        {sec.titre === 'Couleurs' ? (
                                            <Button size="small" onClick={() => majSite({ ...s, pied: { ...pied, ...Object.fromEntries(COULEURS_PIED.map((k) => [k, ''])) } })} data-testid="zbe-pied-couleurs-theme">
                                                Revenir aux couleurs du thème
                                            </Button>
                                        ) : null}
                                    </section>
                                ))}
                            </div>
                        ),
                    },
                    {
                        key: 'reseaux', label: 'Réseaux sociaux',
                        children: RESEAUX.map((r) => (
                            <Controle key={r.cle} controle={{ cle: r.cle, libelle: r.nom, type: 'lien', aide: r.cle === 'facebook' ? 'Adresse https:// complète ; vide = masqué.' : undefined }} valeurs={reseaux} appareil="d" onChange={majReseau} />
                        )),
                    },
                    {
                        key: 'restauration', label: 'Restauration des paramètres par défaut',
                        children: <Restauration pages={pages} pageCourante={pageCourante} restaurer={restaurer || (async () => false)} />,
                    },
                    {
                        key: 'modeles', label: 'Modèles',
                        children: (
                            <div className="zbe-modeles-site">
                                {TEMPLATES_SITE.map((t) => (
                                    <article key={t.id} className="zbe-template zbe-template--site">
                                        <h5>{t.nom}</h5>
                                        <p>{t.description}</p>
                                        <Button size="small" onClick={() => majSite({ ...s, ...t.site, entete: { ...(s.entete || {}), ...(t.site.entete || {}), annonce: t.site.entete?.annonce || { ...annonce, actif: false } }, pied: { ...pied, ...(t.site.pied || {}) } })} data-testid={`zbe-site-modele-${t.id}`}>
                                            Appliquer
                                        </Button>
                                    </article>
                                ))}
                            </div>
                        ),
                    },
                ]} />
            </div>
        </Drawer>
    );
}
