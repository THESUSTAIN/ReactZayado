/**
 * Métadonnées des contenus du CMS (articles, pages), lues côté serveur sur l'API publique /api/cms/*.
 * Un contenu absent ou non publié garde les métadonnées par défaut et n'est pas indexé.
 */
import getHeadData, { generatePageMetadata } from '~/utilities/seo/RoutePathsSEO';

const API = `${(process.env.BACKEND_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/api`;

export async function metadonneesCms(type, slug, canonique) {
    const base = getHeadData(type === 'articles' ? '/blog' : 'UNDEFINED');
    try {
        const r = await fetch(`${API}/cms/${type}/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } });
        if (!r.ok) return { ...generatePageMetadata({ ...base, isIndexed: false, followLinks: false }), title: 'Page introuvable — Zayado Marketplace' };
        const c = await r.json();
        return generatePageMetadata({
            ...base,
            title: `${c.seo_titre || c.titre} — Zayado Marketplace`,
            desc: c.seo_description || c.resume || base.desc,
            canonical: canonique,
        });
    } catch {
        return generatePageMetadata(base);
    }
}
