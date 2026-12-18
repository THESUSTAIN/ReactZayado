/**
 * Mode maintenance de la Marketplace (réglé dans Zayado Admin › Paramètres › Mode maintenance, sans redéploiement).
 * Logique sans interface ; l'écran est dans GardeMaintenance.jsx.
 * Règles : les administrateurs gardent un accès normal (vitrine et /espace-admin) ; la connexion et le retour de
 * session restent ouverts ; seule « marketplace » est lue ici (les autres applications ont leur propre état).
 */
export const APPLICATION = 'marketplace';
export const EVENEMENT = 'zayado:maintenance';
export const INTERVALLE_MS = 20000;

const OUVERTES = ['/login', '/auth/'];
export const cheminOuvert = (chemin) =>
    OUVERTES.some((p) => chemin === p || chemin.startsWith(p.endsWith('/') ? p : `${p}/`));

/** Rôle lu dans le jeton de session (affichage seulement : le serveur revérifie chaque appel). */
export function roleDuJeton(jeton) {
    if (!jeton) return null;
    try {
        const morceau = jeton.split('.')[1];
        if (!morceau) return null;
        const json = atob(morceau.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(morceau.length / 4) * 4, '='));
        const role = JSON.parse(json)?.role;
        return typeof role === 'string' ? role : null;
    } catch {
        return null;
    }
}

export const doitBloquer = (etat, chemin, role) => !!etat?.active && role !== 'admin' && !cheminOuvert(chemin);

/** État de « marketplace » ; null si illisible (on ne bloque jamais sur une erreur). */
export async function lireMaintenance(fetcher = fetch) {
    try {
        const r = await fetcher('/api/public/maintenance', { cache: 'no-store' });
        if (!r.ok) return null;
        const d = await r.json();
        const e = d?.applications?.[APPLICATION];
        return e ? { active: !!e.active, message: String(e.message || '') } : null;
    } catch {
        return null;
    }
}
