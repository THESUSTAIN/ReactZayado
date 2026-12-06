'use client';
/**
 * Profils et passages entre les applications Zayado, côté vitrine.
 * Les droits sont calculés par le serveur (GET /api/marketplace/moi) ; ces aides ne font que les lire
 * pour choisir quoi afficher. Chaque action reste vérifiée par l'API.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { message } from 'antd';
import { messageErreur, ouvrirEspace } from '~/zayado/compte';
import { URL_APP } from '~/zayado/config';

export const STATUTS_VENDEUR = {
    aucun: 'Pas encore vendeur',
    demande: 'Demande en cours de validation',
    actif: 'Vendeur actif',
    refuse: 'Demande refusée',
    suspendu: 'Boutique suspendue',
    revoque: 'Profil vendeur retiré par un administrateur',
};

export function useProfils() {
    const u = useSelector(({ user }) => user);
    const statut = u.profils?.vendeur || 'aucun';
    return {
        ...u,
        vendeurStatut: statut,
        vendeurActif: statut === 'actif',
        adminMarketplace: Boolean(u.profils?.admin),
        peut: (permission) => (u.permissions || []).includes(permission),
    };
}

const ICONES_PROFIL = { client: 'icon-bag2', vendeur: 'icon-store', admin: 'icon-cog' };

/**
 * Bascule entre les profils du compte (CLIENT, VENDEUR, ADMIN) et leurs tableaux de bord, sans se reconnecter.
 * Seuls les profils activés par le serveur sont proposés ; chaque tableau de bord revérifie les droits.
 *   client  → /espace-client ;
 *   vendeur → /espace-vendeur, admin → /espace-admin : tous dans la Marketplace (même domaine, même session).
 * Les données de chaque profil restent attachées au même compte : basculer n'efface rien.
 */
export function SelecteurProfil({ actuel = 'client', variante = 'liste' }) {
    const { tableauxDeBord = [] } = useProfils();
    if (tableauxDeBord.length < 2) return null;
    const elements = tableauxDeBord.map((t) => {
        const courant = t.profil === actuel;
        const contenu = (
            <>
                <i className={ICONES_PROFIL[t.profil] || 'icon-user'} aria-hidden="true" />
                {` Tableau de bord ${t.libelle.toLowerCase()}`}
                {courant ? <span className="zy-profil__courant"> (actuel)</span> : null}
            </>
        );
        const lien =
            t.espace === 'marketplace' ? (
                <Link href={t.chemin} aria-current={courant ? 'page' : undefined}>
                    {contenu}
                </Link>
            ) : (
                <BoutonEspace espace={t.espace} chemin={t.chemin} className="" testid={`mp-profil-${t.profil}`}>
                    {contenu}
                </BoutonEspace>
            );
        return (
            <li key={t.profil} className={courant ? 'active' : ''} data-testid={`mp-profil-item-${t.profil}`}>
                {lien}
            </li>
        );
    });
    if (variante === 'elements') return elements;
    return (
        <nav className="zy-profils" aria-label="Changer de profil" data-testid="mp-selecteur-profil">
            <p className="zy-profils__titre">Mes profils</p>
            <ul className="ps-list--user-links">{elements}</ul>
        </nav>
    );
}

/** Adresse du relais de connexion de l'App : connexion si besoin, puis retour ici avec un code à usage unique. */
export function urlConnexionZayado(chemin = '/') {
    const c = /^\/(?!\/)/.test(chemin) ? chemin : '/';
    return `${URL_APP}/auth/vers/marketplace?chemin=${encodeURIComponent(c)}`;
}

/**
 * Bouton qui ouvre une autre application Zayado avec la session en cours (App, Admin).
 * Sans session valide ici : connexion commune de l'App, qui ramène sur cette page.
 */
export function BoutonEspace({ espace, chemin = '/', className = 'ps-btn', children, testid }) {
    const [envoi, setEnvoi] = useState(false);
    // Espaces de la Marketplace elle-même (client, vendeur, admin) : simple lien interne, même session.
    if (espace === 'marketplace') {
        return (
            <Link href={chemin} className={className} data-testid={testid}>
                {children}
            </Link>
        );
    }
    async function ouvrir(e) {
        e.preventDefault();
        setEnvoi(true);
        try {
            await ouvrirEspace(espace, chemin);
        } catch (err) {
            setEnvoi(false);
            if (err?.response?.status === 401) window.location.assign(urlConnexionZayado(window.location.pathname));
            else message.error(messageErreur(err, "Ouverture impossible pour le moment. Réessayez dans un instant."));
        }
    }
    return (
        <a href="#" onClick={ouvrir} className={className} aria-busy={envoi} data-testid={testid}>
            {envoi ? 'Ouverture…' : children}
        </a>
    );
}
