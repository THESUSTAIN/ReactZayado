'use client';
/**
 * Profils et passages entre les applications Zayado, côté vitrine.
 * Les droits sont calculés par le serveur (GET /api/marketplace/moi) ; ces aides ne font que les lire
 * pour choisir quoi afficher. Chaque action reste vérifiée par l'API.
 */
import React, { useState } from 'react';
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
