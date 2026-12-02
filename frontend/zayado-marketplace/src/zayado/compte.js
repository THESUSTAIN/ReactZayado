/**
 * Compte client de la vitrine : mêmes comptes que l'application Zayado (POST /api/auth/login,
 * /api/auth/register, GET /api/auth/me). Le jeton reste propre à ce domaine (stockage local),
 * comme sur app., admin. et entreprise.zayado.net.
 */
import http from '~/services/httpService';

export const CLE_JETON = 'zy_marketplace_jeton';

function enregistrer(jeton) {
    try {
        if (jeton) window.localStorage.setItem(CLE_JETON, jeton);
        else window.localStorage.removeItem(CLE_JETON);
    } catch {
        /* stockage indisponible : la session ne survivra pas au rechargement */
    }
}

export function jetonPresent() {
    try {
        return Boolean(window.localStorage.getItem(CLE_JETON));
    } catch {
        return false;
    }
}

/** Message lisible renvoyé par l'API (FastAPI : detail texte ou liste de validation). */
export function messageErreur(e, defaut = 'Une erreur est survenue. Réessayez dans un instant.') {
    const d = e?.response?.data?.detail;
    if (typeof d === 'string') return d;
    if (Array.isArray(d) && d[0]?.msg) return 'Vérifiez les informations saisies.';
    if (e?.response?.status === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.';
    if (!e?.response) return 'Connexion au service impossible. Vérifiez votre réseau.';
    return defaut;
}

export async function connexion(email, motDePasse) {
    const { data } = await http.post('/auth/login', { email: email.trim(), password: motDePasse });
    enregistrer(data.access_token);
    return { email: data.email, role: data.role };
}

export async function inscription(email, motDePasse) {
    const { data } = await http.post('/auth/register', { email: email.trim(), password: motDePasse });
    enregistrer(data.access_token);
    return { email: data.email, role: data.role };
}

/** Compte connecté, ou null (aucun jeton, jeton expiré ou compte suspendu). */
export async function moi() {
    if (!jetonPresent()) return null;
    try {
        const { data } = await http.get('/auth/me');
        if (data?.mode !== 'compte') return null;
        return { email: data.email, role: data.role };
    } catch (e) {
        if ([401, 403].includes(e?.response?.status)) enregistrer(null);
        return null;
    }
}

export function deconnexion() {
    enregistrer(null);
}
