/**
 * /sitemap.xml : pages indexables de la vitrine (RoutePathsSEO) + pages et articles publiés du CMS dont le
 * référencement est activé (GET /api/cms/plan-du-site). Calculé à la demande (le backend n'est pas joignable
 * pendant la construction de l'image), mis en cache une heure.
 */
import { getIndexedPaths, SITE_URL } from '~/utilities/seo/RoutePathsSEO';

export const dynamic = 'force-dynamic';

const API = `${(process.env.BACKEND_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/api`;
const absolue = (chemin) => `${SITE_URL.replace(/\/$/, '')}${chemin}`;

export default async function sitemap() {
    const fixes = getIndexedPaths().map((p) => ({ url: absolue(p.canonical), lastModified: p.lastmod, priority: p.priority }));
    let cms = [];
    try {
        const r = await fetch(`${API}/cms/plan-du-site`, { next: { revalidate: 3600 } });
        if (r.ok) {
            cms = ((await r.json()).items || []).map((x) => ({
                url: absolue(x.adresse),
                lastModified: x.maj_le || undefined,
                priority: x.type === 'article' ? 0.6 : 0.5,
            }));
        }
    } catch {
        cms = [];
    }
    const vues = new Set();
    return [...fixes, ...cms].filter((x) => !vues.has(x.url) && vues.add(x.url));
}
