/**
 * Adaptateur Martfury → API Zayado.
 *
 * Le template interroge Strapi avec des « types de collection » et des filtres Strapi
 * (products, product-categories, product-stores…). Ce module traduit ces demandes vers
 * le catalogue public Zayado (/api/catalogue/…) et renvoie les données AU FORMAT attendu
 * par les composants Martfury, pour qu'ils restent réutilisés tels quels.
 *
 * Règle : aucune donnée inventée. Ce que le backend ne gère pas (marques, bannières,
 * articles de blog, promotions, notes clients) renvoie une liste vide, et l'interface
 * masque la section correspondante.
 */
import http from '~/services/httpService';

const NON_GERES = new Set([
    'product-brands',
    'banners',
    'posts',
    'post-categories',
    'product-variants',
]);

// Collections Martfury → listes réellement calculables par le backend.
export const COLLECTIONS = {
    nouveautes: { titre: 'Nouveautés', tri: 'recent' },
    'petits-prix': { titre: 'Petits prix', tri: 'prix_asc' },
};

/** Adresse d'image servie par la même origine quand c'est une photo vendeur Zayado. */
export function urlImage(url) {
    if (!url) return '';
    const m = /\/api\/vendeur\/images\/[\w-]+$/.exec(url);
    return m ? m[0] : url;
}

const media = (url) => (url ? { url: urlImage(url) } : null);

/** Produit Zayado → produit au format Martfury (Strapi 5 « aplati »). */
export function versMartfury(p) {
    if (!p) return null;
    const images = (p.images || []).map(media).filter(Boolean);
    return {
        id: p.id,
        documentId: p.id,
        slug: p.id,
        title: p.titre,
        summary: p.resume,
        description: p.description,
        price: p.prix,
        sale_price: null,
        sale: false,
        currency: p.devise,
        sku: p.sku,
        stock_level: p.stock,
        is_out_of_stock: !p.disponible,
        thumbnail: images[0] || null,
        images,
        product_categories: p.categorie
            ? [{ id: p.categorie.slug, slug: p.categorie.slug, title: p.categorie.nom, name: p.categorie.nom }]
            : [],
        product_store: p.boutique
            ? { id: p.boutique.slug, slug: p.boutique.slug, title: p.boutique.nom, name: p.boutique.nom }
            : null,
        product_brand: null,
        review: null,
        featured: false,
        type: 'simple',
        published_at: p.publie_le,
        // Offre Zayado (2026-12-06) : produit ou service, détails du service, messagerie directe du vendeur.
        zy_type: p.type || 'produit',
        zy_service: p.service || null,
        contact_direct: Boolean(p.contact_direct),
    };
}

export function boutiqueVersMartfury(b) {
    if (!b) return null;
    return {
        id: b.slug,
        slug: b.slug,
        title: b.nom,
        name: b.nom,
        description: b.description,
        site: b.site,
        products_count: b.nombre_produits,
        contact_direct: Boolean(b.contact_direct),
    };
}

export function categorieVersMartfury(c, produits) {
    if (!c) return null;
    return { id: c.slug, slug: c.slug, title: c.nom, name: c.nom, count: c.nombre, products: produits || [] };
}

const valeur = (f) => (f && typeof f === 'object' ? f.$eq ?? f.$in ?? f.$contains ?? f.$containsi : f);

/** Filtres Strapi utilisés par Martfury → paramètres de /api/catalogue/produits. */
export function parametresProduits(query = {}) {
    const f = query.filters || {};
    const p = {};
    const ids = f.id && (f.id.$in || (f.id.$eq !== undefined ? [f.id.$eq] : null));
    if (ids) p.ids = [].concat(ids).join(',');
    const cat = f.product_categories && valeur(f.product_categories.slug);
    if (cat) p.categorie = cat;
    const boutique = f.product_store && valeur(f.product_store.slug);
    if (boutique) p.boutique = boutique;
    const q = f.title && valeur(f.title);
    if (q) p.q = q;
    if (f.price) {
        if (f.price.$gte !== undefined) p.prix_min = f.price.$gte;
        if (f.price.$lte !== undefined) p.prix_max = f.price.$lte;
    }
    const pag = query.pagination || {};
    if (pag.page) p.page = pag.page;
    p.taille = Math.min(Number(pag.pageSize || 12), 48);
    const tri = [].concat(query.sort || [])[0] || '';
    if (/^price:asc/.test(tri)) p.tri = 'prix_asc';
    else if (/^price:desc/.test(tri)) p.tri = 'prix_desc';
    else if (/^title/.test(tri)) p.tri = 'titre';
    else p.tri = 'recent';
    if (query.tri) p.tri = query.tri;
    return p;
}

const metaPagination = (r) => ({
    pagination: { page: r.page, pageSize: r.taille, pageCount: r.pages, total: r.total },
    prix: r.prix,
});

export async function listerProduits(query) {
    const { data } = await http.get('/catalogue/produits', { params: parametresProduits(query) });
    return { data: data.items.map(versMartfury), meta: metaPagination(data) };
}

export async function lireProduit(id) {
    try {
        const { data } = await http.get(`/catalogue/produits/${encodeURIComponent(id)}`);
        return versMartfury(data);
    } catch (e) {
        if (e?.response?.status === 404) return null;
        throw e;
    }
}

export async function listerCategories() {
    const { data } = await http.get('/catalogue/categories');
    return { data: data.items.map((c) => categorieVersMartfury(c)), meta: null };
}

export async function lireCategorie(slug) {
    const [{ data: cats }, produits] = await Promise.all([
        http.get('/catalogue/categories'),
        listerProduits({ filters: { product_categories: { slug: { $eq: slug } } }, pagination: { pageSize: 48 } }),
    ]);
    const c = cats.items.find((x) => x.slug === slug);
    return c ? categorieVersMartfury(c, produits.data) : null;
}

export async function listerBoutiques(query = {}) {
    const q = query?.filters?.title ? valeur(query.filters.title) : '';
    const { data } = await http.get('/catalogue/boutiques', { params: q ? { q } : {} });
    return { data: data.items.map(boutiqueVersMartfury), meta: null };
}

export async function lireBoutique(slug) {
    try {
        const { data } = await http.get(`/catalogue/boutiques/${encodeURIComponent(slug)}`);
        return boutiqueVersMartfury(data);
    } catch (e) {
        if (e?.response?.status === 404) return null;
        throw e;
    }
}

export async function lireCollection(slug, taille = 12) {
    const c = COLLECTIONS[slug];
    if (!c) return null;
    const produits = await listerProduits({ tri: c.tri, pagination: { pageSize: taille } });
    return { id: slug, slug, title: c.titre, products: produits.data };
}

/* ---------- Interface attendue par les services Martfury ---------- */

export async function lister(type, query) {
    if (NON_GERES.has(type)) return { data: [], meta: null };
    switch (type) {
        case 'products':
            return listerProduits(query);
        case 'product-categories':
            return listerCategories();
        case 'product-stores':
            return listerBoutiques(query);
        case 'product-collections': {
            const slug = valeur(query?.filters?.slug);
            const c = await lireCollection(slug, query?.pagination?.pageSize || 12);
            return { data: c ? [c] : [], meta: null };
        }
        default:
            return { data: [], meta: null };
    }
}

export async function lireParId(type, id) {
    if (type === 'products') return lireProduit(id);
    return null;
}

export async function lireParSlug(type, slug) {
    switch (type) {
        case 'products':
            return lireProduit(slug);
        case 'product-categories':
            return lireCategorie(slug);
        case 'product-stores':
            return lireBoutique(slug);
        case 'product-collections':
            return lireCollection(slug);
        default:
            return null;
    }
}
