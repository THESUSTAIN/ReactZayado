/**
 * Lecture côté serveur (rendu Next) des mises en page PUBLIÉES du Page Builder et des paramètres du site.
 * Cache de données Next étiqueté « page-builder » (60 s) : une publication l'invalide aussitôt
 * (POST /api/builder/revalider, appelé par l'éditeur après une publication, réservé aux administrateurs).
 * En cas d'indisponibilité de l'API : null → la vitrine garde son rendu d'origine.
 */
const API = `${(process.env.BACKEND_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/api`;
export const ETIQUETTE = 'page-builder';

async function lire(chemin, sansCache) {
    try {
        const r = await fetch(`${API}${chemin}`, sansCache ? { cache: 'no-store' } : { next: { revalidate: 60, tags: [ETIQUETTE] } });
        return r.ok ? await r.json() : null;
    } catch {
        return null;
    }
}

/** { cle } (vitrine:accueil, systeme:panier…) ou { slug } d'une page publiée du CMS → document publié ou null. */
export async function lireMiseEnPage({ cle = '', slug = '' }, sansCache = false) {
    const q = slug ? `slug=${encodeURIComponent(slug)}` : `cle=${encodeURIComponent(cle)}`;
    const r = await lire(`/cms/builder/rendu?${q}`, sansCache);
    return r?.contenu?.sections?.length ? r.contenu : null;
}

export async function lireReglagesSite() {
    const r = await lire('/cms/builder/site', false);
    return r?.contenu || null;
}
