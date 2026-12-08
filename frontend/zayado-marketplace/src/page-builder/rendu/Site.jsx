'use client';
/**
 * Paramètres du site gérés dans le Page Builder (document « site », version PUBLIÉE) : logo de la Marketplace,
 * informations globales (contact, réseaux, copyright), modèle et options de l'en-tête et du pied de page.
 * Lus une fois par le layout racine (serveur) et distribués par contexte ; sans réglage publié, la vitrine garde
 * exactement son en-tête et son pied de page d'origine.
 * Aperçu : « ?apercu-builder=… » dans l'adresse charge le BROUILLON des paramètres (administrateurs seulement).
 */
import React, { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { urlSure } from '../noyau/securite';

const ContexteSite = createContext(null);
export const useSite = () => useContext(ContexteSite) || {};

export function estApercu() {
    if (typeof window === 'undefined') return false;
    try {
        return new URLSearchParams(window.location.search).has('apercu-builder');
    } catch {
        return false;
    }
}

export function FournisseurSite({ reglages, children }) {
    const [r, setR] = useState(reglages || null);
    useEffect(() => {
        if (!estApercu()) return;
        import('~/espace-pro/lib/api').then(({ call }) =>
            call('/admin/marketplace/builder/documents/site').then((d) => setR(d.contenu)).catch(() => null),
        );
    }, []);
    return <ContexteSite.Provider value={r || {}}>{children}</ContexteSite.Provider>;
}

/** Fournit un réglage donné (éditeur : Canvas avec les paramètres du site en cours de modification). */
export function SiteForce({ reglages, children }) {
    return <ContexteSite.Provider value={reglages || {}}>{children}</ContexteSite.Provider>;
}

export const LOGO_DEFAUT = '/static/img/zayado-logo.png';

export function useLogo() {
    const s = useSite();
    return urlSure(s.logo_marketplace) || LOGO_DEFAUT;
}

/** Barre d'annonce au-dessus de l'en-tête (Paramètres du site › En-tête). */
export function BarreAnnonce() {
    const a = useSite().entete?.annonce;
    if (!a?.actif || !a.texte) return null;
    const style = { ...(a.couleur_fond ? { backgroundColor: a.couleur_fond } : {}), ...(a.couleur_texte ? { color: a.couleur_texte } : {}) };
    const lien = urlSure(a.lien);
    return (
        <div className="zb-annonce" style={style} data-testid="zb-annonce">
            {lien ? <Link href={lien} style={a.couleur_texte ? { color: a.couleur_texte } : undefined}>{a.texte}</Link> : <span>{a.texte}</span>}
        </div>
    );
}

export const RESEAUX = [
    { cle: 'facebook', icone: 'fa fa-facebook', nom: 'Facebook' },
    { cle: 'instagram', icone: 'fa fa-instagram', nom: 'Instagram' },
    { cle: 'linkedin', icone: 'fa fa-linkedin', nom: 'LinkedIn' },
    { cle: 'youtube', icone: 'fa fa-youtube', nom: 'YouTube' },
    { cle: 'tiktok', icone: 'fa fa-music', nom: 'TikTok' },
    { cle: 'x', icone: 'fa fa-twitter', nom: 'X' },
];

export function ReseauxSociaux() {
    const r = useSite().reseaux || {};
    const liens = RESEAUX.filter((x) => /^https:\/\//.test(r[x.cle] || ''));
    if (!liens.length) return null;
    return (
        <ul className="ps-list--social zb-reseaux">
            {liens.map((x) => (
                <li key={x.cle}>
                    <a href={r[x.cle]} target="_blank" rel="noopener noreferrer" aria-label={x.nom}><i className={x.icone} /></a>
                </li>
            ))}
        </ul>
    );
}

/** Pied de page « minimal » : copyright, réseaux et quelques liens. */
export function PiedMinimal() {
    const s = useSite();
    const liens = (s.pied?.liens || []).filter((l) => l.texte && urlSure(l.lien));
    return (
        <footer className="ps-footer zb-pied-minimal">
            <div className="ps-container">
                <div className="zb-pied-minimal__ligne">
                    <p>{s.pied?.copyright || `© ${new Date().getFullYear()} Zayado. Tous droits réservés.`}</p>
                    {liens.length ? <nav>{liens.map((l, i) => <Link key={i} href={urlSure(l.lien)}>{l.texte}</Link>)}</nav> : null}
                    <ReseauxSociaux />
                </div>
            </div>
        </footer>
    );
}
