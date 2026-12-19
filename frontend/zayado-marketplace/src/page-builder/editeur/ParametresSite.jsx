'use client';
/**
 * Paramètres du site (document « site », brouillon et publication à part de chaque page) : logo de la Marketplace,
 * barre d'annonce de l'en-tête, modèle et informations du pied de page, réseaux sociaux, préréglages Martfury.
 * Les changements s'affichent aussitôt dans le Canvas ; la vitrine ne les voit qu'après « Publier les paramètres ».
 */
import React from 'react';
import { Button, Drawer, Space, Tabs, Tag } from 'antd';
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
const PIED = [
    { cle: 'modele', libelle: 'Modèle de pied de page', type: 'choix', options: [{ value: '', label: 'Complet (d’origine)' }, { value: 'complet', label: 'Complet' }, { value: 'simple', label: 'Simple (Martfury Default)' }, { value: 'minimal', label: 'Minimal (une ligne)' }] },
    { cle: 'texte_contact', libelle: 'Phrase « Nous contacter »', type: 'texte' },
    { cle: 'email', libelle: 'E-mail de contact', type: 'texte' },
    { cle: 'telephone', libelle: 'Téléphone', type: 'texte' },
    { cle: 'adresse', libelle: 'Adresse', type: 'texte' },
    { cle: 'copyright', libelle: 'Mention de copyright', type: 'texte', aide: 'Vide : « © année Zayado. Tous droits réservés. »' },
    { cle: 'liens', libelle: 'Liens (pied minimal)', type: 'liste', champs: [{ cle: 'texte', libelle: 'Texte', type: 'texte' }, { cle: 'lien', libelle: 'Lien', type: 'lien' }], titreElement: (x) => x.texte },
];

export default function ParametresSite({ ouvert, fermer, site, majSite, infoSite, enregistrer, publier, ouvrirLogo, zone }) {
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
                        children: PIED.map((c) => <Controle key={c.cle} controle={c} valeurs={pied} appareil="d" onChange={majPied} />),
                    },
                    {
                        key: 'reseaux', label: 'Réseaux sociaux',
                        children: RESEAUX.map((r) => (
                            <Controle key={r.cle} controle={{ cle: r.cle, libelle: r.nom, type: 'lien', aide: r.cle === 'facebook' ? 'Adresse https:// complète ; vide = masqué.' : undefined }} valeurs={reseaux} appareil="d" onChange={majReseau} />
                        )),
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
