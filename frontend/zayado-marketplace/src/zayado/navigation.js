/**
 * Navigation de la vitrine Zayado (2026-12-19) : l'écosystème d'abord, la Marketplace comme l'un de ses espaces.
 * Uniquement des pages qui existent (routes Next ou pages publiées du CMS).
 *
 * Le menu se modifie dans le Page Builder › Paramètres du site › En-tête › Menu principal (liste « à plat » :
 * un lien de niveau « Sous-menu » se range sous le lien principal qui le précède). Sans réglage publié : MENU_PRINCIPAL.
 */
export const MENU_PRINCIPAL = [
    { text: 'Accueil', url: '/' },
    {
        text: 'Nos services', url: '/#services', subMenu: [
            { text: 'VisionAct, le copilote IA', url: '/visionact' },
            { text: 'Faire mon diagnostic', url: '/testez-votre-projet' },
            { text: 'Créer son entreprise', url: '/creer' },
            { text: 'Reprendre une entreprise', url: '/reprendre-une-entreprise' },
            { text: 'Transmettre son entreprise', url: '/ceder-son-entreprise' },
            { text: 'Clarté financière', url: '/clarte-financiere' },
        ],
    },
    {
        text: 'Accompagnement', url: '/reserver-echange', subMenu: [
            { text: 'Réserver un échange', url: '/reserver-echange' },
            { text: 'Accompagnement jusqu’à la signature', url: '/accompagnement-reprise' },
            { text: 'Délégation et équipe Zayado', url: '/#delegation' },
        ],
    },
    {
        text: 'Repos et équilibre', url: '/diagnostic-equilibre', subMenu: [
            { text: 'Diagnostic d’équilibre', url: '/diagnostic-equilibre' },
            { text: 'Séjours de repos (bientôt)', url: '/#sejours' },
        ],
    },
    {
        text: 'Marketplace', url: '/marketplace', subMenu: [
            { text: 'Accueil de la Marketplace', url: '/marketplace' },
            { text: 'Tous les produits', url: '/shop' },
            { text: 'Les boutiques', url: '/stores' },
            { text: 'Vendre sur Zayado', url: '/vendor/become-a-vendor' },
        ],
    },
    { text: 'Blog', url: '/blog' },
    { text: 'Contact', url: '/contact' },
];

/** Menu « à plat » des Paramètres du site → arbre { text, url, subMenu }. Liens non sûrs ignorés. */
const lienSur = (u) => {
    const s = String(u || '').trim();
    return s.startsWith('#') || (s.startsWith('/') && !s.startsWith('//')) || /^https?:\/\//i.test(s) ? s : '';
};
export function menuDepuisReglages(liste) {
    const arbre = [];
    (liste || []).forEach((x) => {
        const url = lienSur(x?.lien);
        if (!x?.texte || !url) return;
        if (x.niveau === 'sous-menu' && arbre.length) {
            const parent = arbre[arbre.length - 1];
            parent.subMenu = [...(parent.subMenu || []), { text: x.texte, url }];
        } else {
            arbre.push({ text: x.texte, url });
        }
    });
    return arbre;
}
/** Arbre → liste à plat (point de départ de l'éditeur du menu). */
export const menuAPlat = (menu = MENU_PRINCIPAL) => menu.flatMap((m) => [
    { texte: m.text, lien: m.url, niveau: 'principal' },
    ...(m.subMenu || []).map((s) => ({ texte: s.text, lien: s.url, niveau: 'sous-menu' })),
]);

/** Pages de l'espace Marketplace : la recherche de l'en-tête y cherche dans les produits. */
const PREFIXES_MARKETPLACE = ['/marketplace', '/shop', '/stores', '/store/', '/product/', '/category/', '/search', '/vendor/',
    '/account/shopping-cart', '/account/checkout', '/account/wishlist', '/account/compare', '/account/orders', '/account/payment-success'];
export const estEspaceMarketplace = (chemin = '') => PREFIXES_MARKETPLACE.some((p) => chemin === p.replace(/\/$/, '') || chemin.startsWith(p.endsWith('/') ? p : `${p}/`) || chemin === p);
