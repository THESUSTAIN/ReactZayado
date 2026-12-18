/**
 * Mode maintenance de la Marketplace (réglé dans Zayado Admin › Paramètres › Mode maintenance, sans redéploiement).
 * Logique sans interface ; l'écran est dans GardeMaintenance.jsx.
 * Règles : la connexion et le retour de session restent ouverts ; chacun se connecte normalement, puis le SERVEUR
 * décide qui passe (champ « acces », compte vérifié en base) ; seule « marketplace » est lue ici (les autres applications ont leur propre état).
 */
export const APPLICATION = 'marketplace';
export const EVENEMENT = 'zayado:maintenance';
export const INTERVALLE_MS = 20000;

const OUVERTES = ['/login', '/auth/'];
export const cheminOuvert = (chemin) =>
    OUVERTES.some((p) => chemin === p || chemin.startsWith(p.endsWith('/') ? p : `${p}/`));

/**
 * Faut-il afficher la page de maintenance ? `acces` est décidé PAR LE SERVEUR après vérification du compte connecté
 * en base : l'interface ne lit jamais le rôle elle-même et n'offre aucun contournement.
 */
export const doitBloquer = (etat, chemin) => !!etat?.active && !etat.acces && !cheminOuvert(chemin);

/** État de « marketplace » ; null si illisible (on ne bloque jamais sur une erreur). */
export async function lireMaintenance(entetes = {}, fetcher = fetch) {
    try {
        const r = await fetcher('/api/public/maintenance', { cache: 'no-store', headers: entetes });
        if (!r.ok) return null;
        const d = await r.json();
        const e = d?.applications?.[APPLICATION];
        return e ? { active: !!e.active, message: String(e.message || ''), acces: e.acces !== false } : null;
    } catch {
        return null;
    }
}
