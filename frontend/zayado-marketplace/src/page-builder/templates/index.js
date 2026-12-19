/**
 * Templates du Page Builder, inspirés des modèles Martfury (sources d'origine copiées, sans modification, dans
 * frontend/zayado-marketplace/templates/martfury/). Quatre états distincts, jamais mélangés :
 *   1. le template ORIGINAL : défini ici, dans le code (lecture seule) ;
 *   2. sa CONFIGURATION PERSONNALISÉE : document « template:{id} » (PUT /builder/templates/{id}) ;
 *   3. la PAGE qui l'utilise : son brouillon (document « page:… » / « vitrine:… », template_id retenu) ;
 *   4. la VERSION PUBLIÉE de cette page (seule lue par la vitrine).
 * Les templates ne contiennent aucune donnée inventée : les widgets lisent les fiches, rayons, boutiques, bannières
 * et articles réels de la Marketplace ; les textes sont des intitulés neutres à adapter.
 */
import { nouvelId, nouvelleSection, parcourir } from '../noyau/arbre';
import { nouveauNoeud } from '../registre';
import { documentAccueilZayado } from './accueilZayado';

export const CATEGORIES_TEMPLATES = [
    { id: 'accueil', nom: 'Pages d’accueil' },
    { id: 'liste-produits', nom: 'Liste des produits' },
    { id: 'fiche-produit', nom: 'Fiche produit' },
    { id: 'boutiques', nom: 'Liste des boutiques' },
    { id: 'blog', nom: 'Blog' },
    { id: 'article', nom: 'Article du blog' },
    { id: 'pages', nom: 'Pages du site' },
    { id: 'entete-pied', nom: 'En-tête et pied de page' },
];

// ── Fabrique ──
const fusion = (a = {}, b = {}) => ({ ...a, ...b });
/** Widget avec ses réglages par défaut, complétés. */
export function w(type, contenu = {}, style = {}, avance = {}) {
    const n = nouveauNoeud(type, nouvelId(type === 'conteneur' ? 'w' : 'w'));
    n.settings = { contenu: fusion(n.settings.contenu, contenu), style: fusion(n.settings.style, style), avance: fusion(n.settings.avance, avance) };
    return n;
}
/** Section : colonnes = [[widgets…], [widgets…]] ; largeurs en % (facultatif). */
export function s(colonnes, { largeurs, style = {}, avance = {}, contenu = {} } = {}) {
    const sec = nouvelleSection(colonnes.length, null, largeurs || colonnes.map(() => Math.round(10000 / colonnes.length) / 100));
    sec.settings = { contenu, style, avance };
    sec.children = sec.children.map((col, i) => ({ ...col, children: colonnes[i] || [] }));
    return sec;
}
const espace = (haut = 40, bas = 40) => ({ padding: { d: { haut, bas } } });
const fond = (couleur) => ({ fond_type: 'couleur', couleur_fond: couleur });
const titreSection = (texte, extra = {}) => w('titre', { texte, balise: 'h2' }, { police_taille: { d: 26, m: 22 }, police_graisse: '600', ...extra });
const doc = (sections, settings = {}) => ({ schema: 1, settings, sections });
const moduleMetier = (reglages = {}) => w('systeme-module', reglages);
const contenuPage = (reglages = {}) => w('systeme-contenu', reglages);
const fil = () => w('fil-ariane', { mode: 'auto', pleine_largeur: true });

const BLEU = '#294174';
const GRIS = '#f5f5f5';

// ── Pages d'accueil ──
const ACCUEIL = [
    {
        id: 'accueil-marketplace-pleine-largeur', nom: 'Marketplace Full Width', original: 'app/page.jsx (home-default)',
        description: 'Carrousel et bannières, atouts, vente flash, rayons, nouveautés et boutiques.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal' })], [w('slider', { emplacement: 'accueil_secondaire', hauteur: { d: 420, m: 200 }, fleches: false })]], { largeurs: [66.67, 33.33], avance: espace(30, 20) }),
            s([[w('atouts', {}, {}, {})]], { avance: espace(10, 30) }),
            s([[w('vente-flash', { titre: 'Les offres du moment', source: 'promotions' })]], { avance: espace(30, 30) }),
            s([[w('slider', { emplacement: 'accueil_promotions', hauteur: { d: 200, m: 140 }, fleches: false })]], { avance: espace(20, 20) }),
            s([[titreSection('Nos rayons'), w('categories', { titre: '', nombre: 12, colonnes: { d: 6, t: 4, m: 2 } })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Nouveautés', source: 'recents', nombre: 10, colonnes: { d: 5, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Meilleures ventes', source: 'meilleures-ventes', nombre: 10, colonnes: { d: 5, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(30, 30) }),
            s([[w('boutiques', { titre: 'Les boutiques de la communauté', nombre: 6 })]], { avance: espace(30, 30) }),
            s([[w('newsletter')]], { style: fond(GRIS), avance: espace(50, 50) }),
        ]),
    },
    {
        id: 'accueil-marketplace-v1', nom: 'Marketplace V1', original: 'app/home/market-place',
        description: 'Bannière d’accueil, atouts, offre du jour, collections par rayon et inscription.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal', hauteur: { d: 480, m: 240 } })]], { style: { largeur_contenu: 'pleine' } }),
            s([[w('atouts')]], { avance: espace(30, 20) }),
            s([[w('offre-speciale', { titre: 'L’offre du jour', source: 'promotions', nombre: 4 })]], { avance: espace(30, 30) }),
            s([[w('banniere', { titre: 'Les promotions des boutiques', sous_titre: 'Prix barrés et offres limitées', texte_bouton: 'Voir les promotions', lien: '/shop' })], [w('banniere', { titre: 'Les nouveautés', sous_titre: 'Les dernières fiches en ligne', texte_bouton: 'Découvrir', lien: '/shop' })]], { avance: espace(20, 20) }),
            s([[w('produits', { titre: 'Recommandés', source: 'vedettes', nombre: 8, colonnes: { d: 4, t: 3, m: 2 } })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Petits prix', source: 'prix-croissants', nombre: 8, colonnes: { d: 4, t: 3, m: 2 }, modele: 'simple' })]], { avance: espace(30, 30) }),
            s([[w('newsletter')]], { style: fond(GRIS), avance: espace(50, 50) }),
        ]),
    },
    {
        id: 'accueil-marketplace-v2', nom: 'Marketplace V2', original: 'app/home/market-place-2',
        description: 'Grande bannière, rayons en vignettes, promotions et produits groupés par rayon.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal', hauteur: { d: 460, m: 240 } })]], { avance: espace(20, 20) }),
            s([[titreSection('Parcourir par rayon', { alignement: { d: 'center' } }), w('categories', { titre: '', nombre: 8, colonnes: { d: 8, t: 4, m: 2 }, modele: 'initiale' })]], { avance: espace(30, 30) }),
            s([[w('slider', { emplacement: 'accueil_promotions', hauteur: { d: 220, m: 150 }, fleches: false })]], { avance: espace(10, 10) }),
            s([[w('produits', { titre: 'Nouveautés', source: 'recents', nombre: 6, colonnes: { d: 6, t: 3, m: 2 } })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Promotions', source: 'promotions', nombre: 6, colonnes: { d: 6, t: 3, m: 2 } })]], { avance: espace(30, 30) }),
            s([[w('services', { titre: 'Services et prestations', nombre: 4 })]], { avance: espace(30, 40) }),
        ]),
    },
    {
        id: 'accueil-marketplace-v3', nom: 'Marketplace V3', original: 'app/home/market-place-3',
        description: 'Recherche mise en avant, offre du jour et groupes de produits avec bannières.',
        construire: () => doc([
            s([[w('hero', { alignement_hero: 'centre' })]], { style: fond('#eef2f8'), avance: espace(60, 60) }),
            s([[w('vente-flash', { titre: 'Offre du jour', source: 'promotions', nombre: 6 })]], { avance: espace(30, 30) }),
            s([[w('banniere', { titre: 'Vendez sur Zayado', sous_titre: 'Ouvrez votre boutique en quelques minutes', texte_bouton: 'Devenir vendeur', lien: '/devenir-vendeur', hauteur: { d: 260, m: 200 } })], [w('produits', { titre: 'Recommandés', source: 'vedettes', nombre: 6, colonnes: { d: 3, t: 3, m: 2 } })]], { largeurs: [33.33, 66.67], avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Meilleures ventes', source: 'meilleures-ventes', nombre: 8, affichage: 'liste', modele: 'horizontal', colonnes: { d: 2, m: 1 } })]], { avance: espace(30, 30) }),
            s([[w('articles', { titre: 'Les derniers articles' })]], { avance: espace(30, 40) }),
        ]),
    },
    {
        id: 'accueil-marketplace-v4', nom: 'Marketplace V4', original: 'app/home/market-place-4',
        description: 'Bannière, meilleurs rayons, offres chaudes et boîtes par rayon.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal', hauteur: { d: 440, m: 240 } })], [w('banniere', { titre: 'Promotions', sous_titre: '', texte_bouton: 'Voir', lien: '/shop', hauteur: { d: 210, m: 160 } }), w('espaceur', { hauteur: { d: 20 } }), w('banniere', { titre: 'Nouveautés', sous_titre: '', texte_bouton: 'Voir', lien: '/shop', hauteur: { d: 210, m: 160 } })]], { largeurs: [66.67, 33.33], avance: espace(20, 20) }),
            s([[w('atouts')]], { avance: espace(10, 20) }),
            s([[w('categories', { titre: 'Meilleurs rayons', nombre: 6, colonnes: { d: 6, t: 3, m: 2 } })]], { avance: espace(30, 30) }),
            s([[w('vente-flash', { titre: 'Offres chaudes', source: 'promotions', nombre: 8 })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Nouveautés', source: 'recents', nombre: 8, colonnes: { d: 4, t: 3, m: 2 }, chargement: 'voir-plus' })]], { avance: espace(30, 40) }),
        ]),
    },
    {
        id: 'accueil-auto-parts', nom: 'Auto Parts', original: 'app/home/auto-part',
        description: 'Bannière sombre, rayons, promotions, offre chaude et recommandations.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal', hauteur: { d: 460, m: 240 } })]], { style: { largeur_contenu: 'pleine' } }),
            s([[w('atouts')]], { style: fond('#222'), avance: espace(20, 20) }),
            s([[w('categories', { titre: 'Rayons', nombre: 8, colonnes: { d: 4, t: 4, m: 2 } })]], { avance: espace(40, 30) }),
            s([[w('offre-speciale', { titre: 'Offre à saisir', source: 'promotions' })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Recommandés pour vous', source: 'vedettes', nombre: 10, colonnes: { d: 5, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(30, 30) }),
            s([[w('boutiques', { titre: 'Les boutiques', nombre: 4, colonnes: { d: 4, t: 2, m: 1 } })]], { avance: espace(30, 40) }),
        ]),
    },
    {
        id: 'accueil-technology', nom: 'Technology', original: 'app/home/technology',
        description: 'Bannière, meilleurs rayons, offre du jour et carrousels de produits.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal', hauteur: { d: 420, m: 220 } })], [w('slider', { emplacement: 'accueil_secondaire', hauteur: { d: 420, m: 200 }, fleches: false })]], { largeurs: [75, 25], avance: espace(20, 20) }),
            s([[w('categories', { titre: 'Meilleurs rayons', nombre: 6, colonnes: { d: 6, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(30, 20) }),
            s([[w('vente-flash', { titre: 'Offre du jour', source: 'promotions', nombre: 8 })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Nouveautés', source: 'recents', nombre: 10, colonnes: { d: 5, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(30, 30) }),
            s([[w('atouts')]], { style: fond(GRIS), avance: espace(30, 30) }),
        ]),
    },
    {
        id: 'accueil-electronic', nom: 'Electronic', original: 'app/home/electronic',
        description: 'Bannière, rayons phares, offre du jour, carrousels et atouts.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal', hauteur: { d: 440, m: 230 } })]], { avance: espace(20, 20) }),
            s([[w('categories', { titre: 'Rayons phares', nombre: 8, colonnes: { d: 8, t: 4, m: 2 } })]], { avance: espace(30, 20) }),
            s([[w('vente-flash', { titre: 'Offre du jour', source: 'promotions', nombre: 6 })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Meilleures ventes', source: 'meilleures-ventes', nombre: 10, colonnes: { d: 5, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(30, 30) }),
            s([[w('atouts')]], { avance: espace(30, 40) }),
        ]),
    },
    {
        id: 'accueil-furniture', nom: 'Furniture', original: 'app/home/furniture',
        description: 'Grande image, rayons, tendances, meilleures ventes et boutiques.',
        construire: () => doc([
            s([[w('slider', { emplacement: 'accueil_principal', hauteur: { d: 560, m: 280 }, transition: 'fondu', position_texte: 'centre' })]], { style: { largeur_contenu: 'pleine' } }),
            s([[w('atouts')]], { avance: espace(30, 20) }),
            s([[titreSection('Explorer les rayons', { alignement: { d: 'center' } }), w('categories', { titre: '', nombre: 6, colonnes: { d: 3, t: 3, m: 2 } })]], { avance: espace(40, 30) }),
            s([[w('produits', { titre: 'Tendances', source: 'vedettes', nombre: 8, colonnes: { d: 4, t: 3, m: 2 }, affichage: 'commutable' })]], { avance: espace(30, 30) }),
            s([[w('produits', { titre: 'Meilleures ventes', source: 'meilleures-ventes', nombre: 8, colonnes: { d: 4, t: 3, m: 2 } })]], { avance: espace(30, 30) }),
            s([[w('boutiques', { titre: 'Nos créateurs', nombre: 3 })]], { style: fond(GRIS), avance: espace(40, 40) }),
        ]),
    },
].map((t) => ({ ...t, categorie: 'accueil', cles: ['vitrine:accueil', 'page'] }));

// Accueil de la vitrine Zayado (écosystème) : modèle par défaut de « / » (vitrine:zayado).
ACCUEIL.unshift({
    id: 'accueil-zayado-ecosysteme', nom: 'Zayado — Accueil écosystème', original: 'templates/accueilZayado.js',
    description: 'Marque, constat, formes de soutien, parcours, piliers, délégation, séjours (liste d’attente), Marketplace, blog.',
    construire: () => documentAccueilZayado(),
    categorie: 'accueil', cles: ['vitrine:zayado', 'vitrine:accueil', 'page'],
});

// ── Liste des produits (module métier protégé) ──
const LISTE = [
    { id: 'shop-default', nom: 'Shop Default', original: 'app/shop', description: 'Bannières, rayons puis le catalogue avec filtres à gauche.', banniere: true, rayons: true, reglages: { barre_laterale: 'gauche', colonnes: 4 } },
    { id: 'shop-categories', nom: 'Shop Categories', original: 'app/shop/shop-categories', description: 'Rayons en vignettes au-dessus du catalogue.', rayons: true, reglages: { barre_laterale: 'gauche', colonnes: 4 } },
    { id: 'shop-sidebar', nom: 'Shop Sidebar', original: 'app/shop/shop-sidebar', description: 'Bannière et catalogue avec filtres à droite.', banniere: true, reglages: { barre_laterale: 'droite', colonnes: 3 } },
    { id: 'shop-sans-banniere', nom: 'Shop Without Banner', original: 'app/shop/shop-sidebar-without-banner', description: 'Catalogue seul, filtres à gauche.', reglages: { barre_laterale: 'gauche', colonnes: 4 } },
    { id: 'shop-carrousel', nom: 'Shop Carousel', original: 'app/shop/shop-carousel', description: 'Carrousels (nouveautés, promotions) puis le catalogue.', carrousels: true, reglages: { barre_laterale: 'gauche', colonnes: 4 } },
].map((t) => ({
    ...t,
    categorie: 'liste-produits',
    cles: ['vitrine:boutique'],
    construire: () => doc([
        s([[fil()]], { style: { largeur_contenu: 'pleine' } }),
        ...(t.banniere ? [s([[w('slider', { emplacement: 'rayons', hauteur: { d: 300, m: 160 } })]], { avance: espace(20, 10) })] : []),
        ...(t.rayons ? [s([[w('categories', { titre: 'Rayons', nombre: 6, colonnes: { d: 6, t: 3, m: 2 }, afficher_nombre: true })]], { avance: espace(20, 10) })] : []),
        ...(t.carrousels ? [
            s([[w('produits', { titre: 'Nouveautés', source: 'recents', nombre: 10, colonnes: { d: 5, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(20, 10) }),
            s([[w('produits', { titre: 'Promotions', source: 'promotions', nombre: 10, colonnes: { d: 5, t: 3, m: 2 }, affichage: 'carrousel' })]], { avance: espace(10, 10) }),
        ] : []),
        s([[moduleMetier(t.reglages)]], { style: { largeur_contenu: 'pleine' }, avance: espace(20, 40) }),
    ]),
}));

// ── Fiche produit ──
const FICHE = [
    { id: 'produit-default', nom: 'Default', modele: 'default', original: 'app/product/[pid]' },
    { id: 'produit-extended', nom: 'Extended', modele: 'extended', original: 'app/product/extended' },
    { id: 'produit-full-content', nom: 'Full Content', modele: 'full-content', original: 'app/product/full-content' },
    { id: 'produit-boxed', nom: 'Boxed', modele: 'boxed', original: 'app/product/boxed' },
    { id: 'produit-sidebar', nom: 'Sidebar', modele: 'sidebar', original: 'app/product/sidebar' },
].map((t) => ({
    ...t,
    categorie: 'fiche-produit',
    cles: ['vitrine:produit'],
    description: `Fiche produit Martfury « ${t.nom} » (le contenu de chaque fiche reste celui du catalogue).`,
    construire: () => doc([
        s([[fil()]], { style: { largeur_contenu: 'pleine' } }),
        s([[moduleMetier({ modele: t.modele, produits_associes: true, barre_widgets: t.modele !== 'full-content' })]], { style: { largeur_contenu: 'pleine' }, avance: espace(10, 30) }),
        ...(t.modele === 'extended' ? [s([[w('produits', { titre: 'Vous aimerez aussi', source: 'vedettes', nombre: 6, colonnes: { d: 6, t: 3, m: 2 } })]], { avance: espace(20, 40) })] : []),
    ]),
}));

// ── Boutiques, blog, articles ──
const AUTRES = [
    {
        id: 'boutiques-liste', nom: 'Store List', categorie: 'boutiques', cles: ['vitrine:boutiques'], original: 'app/stores',
        description: 'Titre, recherche et liste des boutiques.',
        construire: () => doc([
            s([[fil()]], { style: { largeur_contenu: 'pleine' } }),
            s([[w('titre', { texte: 'Les boutiques', balise: 'h1' }, { alignement: { d: 'center' } }), w('texte', { texte: 'Découvrez les vendeurs de la Marketplace et leurs créations.' }, { alignement: { d: 'center' } })]], { avance: espace(30, 10) }),
            s([[moduleMetier({ recherche: true, colonnes: 3 })]], { avance: espace(10, 40) }),
        ]),
    },
    ...[
        { id: 'blog-grille', nom: 'Blog Grid', reglages: { modele: 'grille', barre_laterale: 'aucune' }, original: 'app/blog' },
        { id: 'blog-miniature', nom: 'Blog Small Thumb', reglages: { modele: 'miniature', barre_laterale: 'aucune' }, original: 'app/blog/blog-small-thumbnail' },
        { id: 'blog-gauche', nom: 'Blog Left Sidebar', reglages: { modele: 'grille', barre_laterale: 'gauche' }, original: 'app/blog/blog-left-sidebar' },
        { id: 'blog-droite', nom: 'Blog Right Sidebar', reglages: { modele: 'grille', barre_laterale: 'droite' }, original: 'app/blog/blog-right-sidebar' },
    ].map((t) => ({
        ...t, categorie: 'blog', cles: ['vitrine:blog'], description: `Blog Martfury « ${t.nom.replace('Blog ', '')} ».`,
        construire: () => doc([
            s([[fil()]], { style: { largeur_contenu: 'pleine' } }),
            s([[w('titre', { texte: 'Le blog', balise: 'h1' }, { alignement: { d: 'center' } })]], { avance: espace(30, 0) }),
            s([[moduleMetier(t.reglages)]], { avance: espace(10, 40) }),
        ]),
    })),
    ...[
        { id: 'article-1', nom: 'Single Blog 1', modele: '1', original: 'app/post/default' },
        { id: 'article-2', nom: 'Single Blog 2', modele: '2', original: 'app/post/detail-2' },
        { id: 'article-3', nom: 'Single Blog 3', modele: '3', original: 'app/post/detail-3' },
    ].map((t) => ({
        ...t, categorie: 'article', cles: ['vitrine:article'], description: `Article Martfury « ${t.nom} » (texte de l’article géré dans Contenus › Blog).`,
        construire: () => doc([
            s([[moduleMetier({ modele: t.modele })]], { style: { largeur_contenu: 'pleine' } }),
            s([[w('articles', { titre: 'À lire aussi', nombre: 3 })]], { avance: espace(30, 40) }),
        ]),
    })),
];

// ── Pages du site (système et libres) ──
const PAGES = [
    { id: 'page-panier', nom: 'Panier', slug: 'panier', original: 'app/account/shopping-cart', titre: 'Votre panier' },
    { id: 'page-commande', nom: 'Paiement', slug: 'commande', original: 'app/account/checkout', titre: 'Finaliser la commande' },
    { id: 'page-favoris', nom: 'Favoris', slug: 'favoris', original: 'app/account/wishlist', titre: 'Vos favoris', suggestions: true },
    { id: 'page-comparateur', nom: 'Comparateur', slug: 'comparateur', original: 'app/account/compare', titre: 'Comparer les produits' },
    { id: 'page-suivi', nom: 'Suivi de commande', slug: 'suivi-commande', original: 'app/account/order-tracking', titre: 'Suivre une commande' },
    { id: 'page-boutique-vendeur', nom: 'Boutique d’un vendeur', slug: 'boutique-vendeur', original: 'app/store/[slug]', titre: '' },
].map((t) => ({
    ...t,
    categorie: 'pages',
    cles: [`systeme:${t.slug}`],
    description: `Page « ${t.nom} » : le module métier reste protégé, vous l’entourez de sections.`,
    construire: () => doc([
        s([[fil()]], { style: { largeur_contenu: 'pleine' } }),
        ...(t.titre ? [s([[w('titre', { texte: t.titre, balise: 'h1' })]], { avance: espace(30, 0) })] : []),
        s([[moduleMetier()]], { style: { largeur_contenu: 'pleine' }, avance: espace(10, 30) }),
        ...(t.suggestions ? [s([[w('produits', { titre: 'Vous aimerez aussi', source: 'vedettes', nombre: 4, colonnes: { d: 4, t: 2, m: 2 } })]], { avance: espace(20, 40) })] : []),
    ]),
}));

const PAGES_CONTENU = [
    {
        id: 'page-a-propos', nom: 'À propos', slug: 'a-propos', original: 'app/page/about-us',
        construire: () => doc([
            s([[w('hero', { surtitre: 'À propos', titre: 'Une Marketplace de boutiques indépendantes', texte: 'Présentez ici votre histoire et vos engagements.', recherche: false, liens: [] })]], { style: fond('#eef2f8'), avance: espace(60, 60) }),
            s([[contenuPage({ afficher_titre: false })]], { avance: espace(40, 20) }),
            s([[w('atouts')]], { avance: espace(20, 30) }),
            s([[w('boutiques', { titre: 'Quelques boutiques', nombre: 3 })]], { avance: espace(20, 40) }),
        ]),
    },
    {
        id: 'page-contact', nom: 'Contact', slug: 'contact', original: 'app/page/contact-us',
        construire: () => doc([
            s([[fil()]], { style: { largeur_contenu: 'pleine' } }),
            s([[contenuPage()], [w('icone', { icone: 'icon-envelope', titre: 'Une question sur une commande ?', texte: 'Écrivez directement à la boutique depuis votre espace client : elle connaît votre commande.', lien: '/espace-client' }), w('espaceur', { hauteur: { d: 20 } }), w('icone', { icone: 'icon-store', titre: 'Vous vendez ?', texte: 'Retrouvez vos commandes et vos messages dans l’espace vendeur.', lien: '/espace-vendeur' })]], { largeurs: [60, 40], avance: espace(30, 40) }),
        ]),
    },
    {
        id: 'page-faq', nom: 'FAQs', slug: 'faq', original: 'app/page/faqs',
        construire: () => doc([
            s([[fil()]], { style: { largeur_contenu: 'pleine' } }),
            s([[contenuPage({ afficher_faq: true })]], { avance: espace(30, 30) }),
            s([[w('banniere', { titre: 'Vous ne trouvez pas la réponse ?', sous_titre: 'Contactez-nous', texte_bouton: 'Nous écrire', lien: '/contact', hauteur: { d: 200, m: 180 }, position_texte: 'centre' })]], { avance: espace(10, 40) }),
        ]),
    },
    {
        id: 'page-404', nom: 'Page 404', slug: '404', original: 'app/page/page-404',
        construire: () => doc([
            s([[w('titre', { texte: '404', balise: 'h1' }, { alignement: { d: 'center' }, police_taille: { d: 120, m: 80 }, couleur_texte: BLEU }), w('titre', { texte: 'Cette page n’existe pas', balise: 'h3' }, { alignement: { d: 'center' } }), contenuPage({ afficher_titre: false }), w('bouton', { texte: 'Retour à l’accueil', lien: '/' }, { alignement: { d: 'center' } }), w('espaceur', { hauteur: { d: 30 } }), w('recherche')]], { avance: espace(60, 60) }),
        ]),
    },
    {
        id: 'page-devenir-vendeur', nom: 'Devenir vendeur', slug: 'devenir-vendeur', original: 'app/vendor/become-a-vendor',
        construire: () => doc([
            s([[w('hero', { surtitre: 'Vendre sur Zayado', titre: 'Ouvrez votre boutique', texte: 'Présentez vos créations à la communauté Zayado.', recherche: false, bouton_texte: 'Créer ma boutique', bouton_lien: '/espace-vendeur', liens: [] })]], { style: fond('#eef2f8'), avance: espace(70, 70) }),
            s([[w('icone', { icone: 'icon-store', titre: '1. Créez votre boutique', texte: 'Nom, présentation et coordonnées.' })], [w('icone', { icone: 'icon-tag', titre: '2. Ajoutez vos fiches', texte: 'Photos, prix et stock.' })], [w('icone', { icone: 'icon-truck', titre: '3. Expédiez', texte: 'Vous suivez vos commandes depuis votre espace.' })]], { avance: espace(40, 30) }),
            s([[contenuPage({ afficher_titre: false })]], { avance: espace(20, 40) }),
        ]),
    },
].map((t) => ({ ...t, categorie: 'pages', cles: [`systeme:${t.slug}`, 'page'], description: `Page « ${t.nom} » : texte et FAQ restent gérés dans Pages.` }));

const PAGE_LIBRE = [
    {
        id: 'page-vierge', nom: 'Page vierge', categorie: 'pages', cles: ['page'], original: 'app/page/blank', description: 'Une section d’une colonne.',
        construire: () => doc([s([[w('titre', { texte: 'Titre de la page', balise: 'h1' }), w('texte')]], { avance: espace(40, 40) })]),
    },
    {
        id: 'page-landing', nom: 'Page promotionnelle', categorie: 'pages', cles: ['page', 'vitrine:accueil'], original: 'app/page/blank', description: 'Accroche, compte à rebours, produits en promotion.',
        construire: () => doc([
            s([[w('banniere', { titre: 'Titre de l’opération', sous_titre: 'Décrivez l’offre', texte_bouton: 'Voir les produits', lien: '/shop', hauteur: { d: 380, m: 240 }, position_texte: 'centre' })]], { style: { largeur_contenu: 'pleine' } }),
            s([[w('compte-a-rebours')]], { avance: espace(30, 10) }),
            s([[w('produits', { titre: 'Les produits de l’opération', source: 'promotions', nombre: 8, chargement: 'voir-plus' })]], { avance: espace(20, 40) }),
        ]),
    },
];

/** En-têtes et pieds de page : préréglages des Paramètres du site (document « site »). */
export const TEMPLATES_SITE = [
    { id: 'site-standard', nom: 'Standard', description: 'En-tête Zayado, pied de page complet (rayons, liens, contact).', original: 'components/shared/footers/FooterFullwidth.jsx', site: { pied: { modele: 'complet' } } },
    { id: 'site-annonce', nom: 'Avec barre d’annonce', description: 'Barre d’annonce bleue au-dessus de l’en-tête, pied complet.', original: 'components/shared/headers/HeaderMarketPlace.jsx', site: { entete: { annonce: { actif: true, texte: 'Livraison suivie par chaque boutique', lien: '/shop', couleur_fond: BLEU, couleur_texte: '#ffffff' } }, pied: { modele: 'complet' } } },
    { id: 'site-simple', nom: 'Pied de page simple', description: 'Pied de page Martfury Default (colonnes réduites).', original: 'components/shared/footers/FooterDefault.jsx', site: { pied: { modele: 'simple' } } },
    { id: 'site-minimal', nom: 'Pied de page minimal', description: 'Copyright, liens utiles et réseaux sociaux sur une ligne.', original: 'components/shared/footers/FooterSecond.jsx', site: { pied: { modele: 'minimal' } } },
].map((t) => ({ ...t, categorie: 'entete-pied' }));

export const TEMPLATES = [...ACCUEIL, ...LISTE, ...FICHE, ...AUTRES, ...PAGES, ...PAGES_CONTENU, ...PAGE_LIBRE];
export const templateParId = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES_SITE.find((t) => t.id === id);

/** Templates conseillés pour un document (clé, page de Pages) ; les autres restent applicables. */
export function templatesPour(cle, page) {
    const cles = [cle];
    if (page?.systeme) cles.push(`systeme:${page.slug}`);
    if (cle.startsWith('page:') && !page?.systeme) cles.push('page');
    return TEMPLATES.filter((t) => t.cles.some((c) => cles.includes(c)));
}

/**
 * Adapte un document de template aux règles de la page : retire les composants système que la page n'accepte pas,
 * ajoute ceux qu'elle exige (une seule fois). L'accueil peut garder (ou non) son contenu d'origine.
 */
export function adapter(d, exigences = {}, cle = '') {
    const permis = new Set(Object.keys(exigences));
    if (cle === 'vitrine:accueil') permis.add('systeme-module');
    const vus = {};
    const filtrer = (liste) => liste
        .filter((n) => {
            if (!String(n.type).startsWith('systeme-')) return true;
            if (!permis.has(n.type) || vus[n.type]) return false;
            vus[n.type] = true;
            return true;
        })
        .map((n) => (n.children ? { ...n, children: filtrer(n.children) } : n));
    const out = { ...d, sections: filtrer(d.sections || []) };
    Object.keys(exigences).forEach((type) => {
        let present = false;
        parcourir(out, (n) => {
            if (n.type === type) present = true;
        });
        if (!present) out.sections = [...out.sections, s([[w(type)]], { style: type === 'systeme-module' ? { largeur_contenu: 'pleine' } : {}, avance: espace(20, 40) })];
    });
    return out;
}
