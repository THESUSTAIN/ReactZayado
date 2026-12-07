/**
 * Adresse publique des pages système du CMS : les pages fonctionnelles (panier, commande…) ont leur propre route de
 * la vitrine ; les pages de contenu et les pages libres sont servies sur /page/{adresse}.
 */
export const ROUTES_SYSTEME = {
    panier: '/account/shopping-cart',
    commande: '/account/checkout',
    favoris: '/account/wishlist',
    comparateur: '/account/compare',
    'suivi-commande': '/account/orders',
    'boutique-vendeur': '/stores',
};

export const adressePage = (p) => (p.systeme && ROUTES_SYSTEME[p.slug]) || `/page/${p.slug}`;
