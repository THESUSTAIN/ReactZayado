/** Réglages publics de la vitrine (fixés au build par NEXT_PUBLIC_*, valeurs de production par défaut). */
export const URL_APP = (process.env.NEXT_PUBLIC_URL_APP || 'https://app.zayado.net').replace(/\/$/, '');
export const URL_SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://marketplace.zayado.net').replace(/\/$/, '');
export const NOM = 'Zayado Marketplace';
export const EMAIL_CONTACT = 'contact@zayado.net';

// Pages existantes de l'application Zayado (mêmes textes légaux partout).
export const LIENS_APP = {
    espaceVendeur: `${URL_APP}/espace-vendeur`,
    confidentialite: `${URL_APP}/legal/confidentialite`,
    conditions: `${URL_APP}/legal/cgu`,
    mentions: `${URL_APP}/legal/mentions-legales`,
    cgv: `${URL_APP}/legal/cgv`,
    contratVendeur: `${URL_APP}/legal/contrat-partenariat`,
    motDePasseOublie: `${URL_APP}/login`,
};
