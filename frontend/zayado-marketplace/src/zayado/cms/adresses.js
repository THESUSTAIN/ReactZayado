/**
 * Adresse publique des contenus du CMS. Pages et articles sont servis à la racine de la vitrine, sur l'adresse
 * choisie dans /espace-admin (« /{adresse} », un ou plusieurs segments). Les pages système fonctionnelles
 * (panier, commande…) ont leur propre route de la vitrine.
 */
export const ROUTES_SYSTEME = {
    panier: '/account/shopping-cart',
    commande: '/account/checkout',
    favoris: '/account/wishlist',
    comparateur: '/account/compare',
    'suivi-commande': '/account/orders',
    'boutique-vendeur': '/stores',
};

export const adressePage = (p) => (p.systeme && ROUTES_SYSTEME[p.slug]) || `/${p.slug}`;
export const adresseArticle = (a) => `/${a.slug}`;
