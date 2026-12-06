'use client';
/**
 * Appels JSON des espaces pro (vendeur, admin) avec la session de la Marketplace.
 * Même identité que Zayado App : le jeton Marketplace (zy_marketplace_jeton) est accepté par toutes les routes
 * /api/vendeur/* et /api/admin/marketplace/* — le serveur revérifie les droits à chaque appel.
 * En cas d'erreur, lève une Error dont .message est le texte lisible du backend et .erreurs la liste détaillée.
 */
import { CLE_JETON, enregistrer } from '~/zayado/compte';

const API = '/api';

export function getToken() {
    try {
        return window.localStorage.getItem(CLE_JETON);
    } catch {
        return null;
    }
}

export function setToken(jeton) {
    enregistrer(jeton);
}

export async function call(path, method = 'GET', body) {
    const token = getToken();
    const r = await fetch(`${API}${path}`, {
        method,
        headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try {
        data = await r.json();
    } catch {
        /* corps vide */
    }
    if (r.status === 401) {
        // Session expirée : reconnexion sur la Marketplace, puis retour à la page en cours.
        enregistrer(null);
        const ici = `${window.location.pathname}${window.location.search}`;
        if (!window.location.pathname.startsWith('/account/login')) {
            window.location.assign(`/account/login?next=${encodeURIComponent(ici)}`);
        }
    }
    if (!r.ok) {
        const d = data && data.detail;
        const err = new Error(typeof d === 'string' ? d : (d && d.message) || `Erreur ${r.status}`);
        err.erreurs = (d && d.erreurs) || [];
        err.status = r.status;
        throw err;
    }
    return data;
}
