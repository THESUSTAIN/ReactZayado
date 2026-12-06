/**
 * Compte de la vitrine : l'identité Zayado unique (mêmes comptes que l'App, l'Admin et l'Entreprise).
 * Le jeton reste propre à ce domaine (stockage local), comme sur app., admin. et entreprise.zayado.net.
 * Les profils Marketplace (CLIENT / VENDEUR / ADMIN) et les permissions viennent du serveur
 * (GET /api/marketplace/moi) : l'interface ne décide jamais d'un droit, elle n'affiche que ce qu'il permet.
 */
import http from '~/services/httpService';

export const CLE_JETON = 'zy_marketplace_jeton';

export function enregistrer(jeton) {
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
    if (d && typeof d.message === 'string') return d.message;
    if (Array.isArray(d) && d[0]?.msg) return 'Vérifiez les informations saisies.';
    if (e?.response?.status === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.';
    if (!e?.response) return 'Connexion au service impossible. Vérifiez votre réseau.';
    return defaut;
}

export async function connexion(email, motDePasse) {
    const { data } = await http.post('/auth/login', { email: email.trim(), password: motDePasse });
    enregistrer(data.access_token);
    return moi();
}

export async function inscription(email, motDePasse) {
    const { data } = await http.post('/auth/register', { email: email.trim(), password: motDePasse });
    enregistrer(data.access_token);
    memoriserLienLocal(data.verification_email);
    return moi();   // crée le profil CLIENT Marketplace et renvoie les permissions
}

// Développement local uniquement : sans e-mail possible (adresse http://localhost), l'API renvoie le lien directement.
const CLE_LIEN_LOCAL = 'zy_marketplace_lien_verification';
function memoriserLienLocal(v) {
    try {
        if (v?.lien_direct) window.sessionStorage.setItem(CLE_LIEN_LOCAL, v.lien_direct);
    } catch {
        /* sans stockage : le lien reste disponible via « Renvoyer l'e-mail » */
    }
}
export function lienLocal() {
    try {
        return window.sessionStorage.getItem(CLE_LIEN_LOCAL) || '';
    } catch {
        return '';
    }
}

/** Renvoie l'e-mail de confirmation d'adresse (lien à usage unique, 48 h). */
export async function renvoyerVerification() {
    const { data } = await http.post('/auth/verification-email/envoyer', { espace: 'marketplace' });
    memoriserLienLocal(data);
    return data;
}

/** /auth/verifier-email#jeton=… : confirme l'adresse (le lien n'ouvre pas de session). */
export async function confirmerEmail(jeton) {
    const { data } = await http.post('/auth/verification-email/confirmer', { jeton });
    try {
        window.sessionStorage.removeItem(CLE_LIEN_LOCAL);
    } catch {
        /* rien à nettoyer */
    }
    return data;
}

/** Compte connecté avec ses profils Marketplace, ou null (aucun jeton, jeton expiré ou compte suspendu). */
export async function moi() {
    if (!jetonPresent()) return null;
    try {
        const { data } = await http.get('/marketplace/moi');
        return {
            email: data.compte.email,
            emailVerifie: data.compte.email_verifie !== false,
            profils: data.profils,
            permissions: data.permissions || [],
            vendeur: data.vendeur || {},
            boutique: data.boutique || {},
            tableauxDeBord: data.tableaux_de_bord || [],
        };
    } catch (e) {
        if ([401, 403].includes(e?.response?.status)) enregistrer(null);
        return null;
    }
}

/** Onboarding vendeur : la demande est validée ensuite par un administrateur de la Marketplace. */
export async function demanderVendeur(boutique) {
    await http.post('/marketplace/vendeur/demande', boutique);
    return moi();
}

/** Ouvre une autre application Zayado (App, Admin) sans se reconnecter : code à usage unique, 60 s. */
export async function ouvrirEspace(espace, chemin = '/') {
    const { data } = await http.post('/auth/transfert', { espace, chemin });
    window.location.assign(data.url);
}

/** /auth/retour#code=… : échange le code reçu d'une autre application Zayado contre le jeton de ce domaine. */
export async function recevoirTransfert(code) {
    const { data } = await http.post('/auth/transfert/echange', { code });
    enregistrer(data.access_token);
}

// ── Méthodes de connexion proposées ici (activées et configurées dans Zayado Admin › Configuration des SSO) ──
// Réponse : { mot_de_passe, lien_magique, google, microsoft, facebook, thesustain } → true / false.
// Le serveur refuse de toute façon une méthode désactivée : cette liste ne sert qu'à ne pas proposer un bouton inutile.
let methodesEnCours = null;
export function fournisseursSso() {
    methodesEnCours =
        methodesEnCours ||
        http
            .get('/identite/fournisseurs')
            .then(({ data }) => data || {})
            .catch(() => {
                methodesEnCours = null;
                return {};
            });
    return methodesEnCours;
}

/** Lien de connexion par e-mail (valable 15 minutes, usage unique) ; il ramène sur /login de ce site. */
export async function demanderLienMagique(email, suite = '/') {
    const { data } = await http.post('/connexion/lien', { email: email.trim(), origin: window.location.origin, suite });
    return data;
}

/** /login?token=… : consomme le lien reçu par e-mail et ouvre la session sur ce domaine. */
export async function connexionParLien(jeton) {
    const { data } = await http.post('/connexion/verifier', { token: jeton });
    enregistrer(data.access_token);
    return moi();
}

export async function demarrerSso(fournisseur, { suite = '/', profil = 'client', consentement = false } = {}) {
    const { data } = await http.post(`/identite/oauth/${fournisseur}/debut`, {
        espace: 'marketplace',
        suite,
        profil,
        consentement,
    });
    window.location.assign(data.url);
}

export async function lireTicket(ticket) {
    const { data } = await http.post('/identite/en-attente', { ticket });
    return data;
}

export async function creerDepuisTicket(ticket, profil) {
    const { data } = await http.post('/identite/en-attente/creer', { ticket, consentement: true, profil });
    enregistrer(data.access_token);
    return data;
}

export async function lierTicket(ticket) {
    const { data } = await http.post('/identite/en-attente/lier', { ticket });
    return data;
}

export function deconnexion() {
    enregistrer(null);
}

/** Déconnexion de toutes les applications Zayado (App, Admin, Entreprise, Marketplace) et de tous les appareils. */
export async function deconnexionGlobale() {
    try {
        await http.post('/auth/deconnexion-globale', {});
    } finally {
        enregistrer(null);
    }
}
