/**
 * Référencement des contenus du CMS (pages, articles) servis à la racine de la vitrine : lecture côté serveur de
 * GET /api/cms/adresse, métadonnées (titre, description, mots-clés, image de partage, indexation) et données
 * structurées schema.org (WebPage / BlogPosting, BreadcrumbList, FAQPage) pour les moteurs et les assistants IA.
 */
import { cache } from 'react';
import getHeadData, { generatePageMetadata, OG_IMAGE, SITE_NAME, SITE_URL } from '~/utilities/seo/RoutePathsSEO';

const API = `${(process.env.BACKEND_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/api`;

/** Contenu publié à cette adresse, { redirection } ou null (introuvable). Sans cache : une publication se voit aussitôt. */
export const lireAdresse = cache(async (chemin) => {
    try {
        const r = await fetch(`${API}/cms/adresse?chemin=${encodeURIComponent(chemin)}`, { cache: 'no-store' });
        return r.ok ? await r.json() : null;
    } catch {
        return null;
    }
});

const absolue = (u) => (!u ? '' : /^https?:\/\//i.test(u) ? u : `${SITE_URL.replace(/\/$/, '')}${u}`);

export function metadonneesContenu(c) {
    const base = getHeadData('UNDEFINED');
    if (!c || c.redirection) {
        return { ...generatePageMetadata({ ...base, isIndexed: false, followLinks: false }), title: 'Page introuvable — Zayado Marketplace' };
    }
    const canonique = `/${c.slug}`;
    const indexer = c.seo_indexer !== false;
    const m = generatePageMetadata({
        ...base,
        title: `${c.seo_titre || c.titre} — ${SITE_NAME}`,
        desc: c.seo_description || c.resume || c.geo_resume || base.desc,
        canonical: canonique,
        isIndexed: indexer,
        followLinks: indexer,
    });
    const image = c.seo_image || (c.type === 'article' ? c.image : '') || OG_IMAGE;
    const motsCles = (c.seo_mots_cles || '').split(',').map((x) => x.trim()).filter(Boolean);
    return {
        ...m,
        keywords: motsCles.length ? motsCles : m.keywords,
        openGraph: {
            ...m.openGraph,
            type: c.type === 'article' ? 'article' : 'website',
            images: [{ url: image, alt: c.titre }],
            ...(c.type === 'article' ? { publishedTime: c.publie_le || undefined, modifiedTime: c.maj_le || undefined } : {}),
        },
        twitter: { ...m.twitter, images: [image] },
    };
}

/** Données structurées JSON-LD du contenu (tableau de graphes schema.org). */
export function donneesStructurees(c) {
    const url = absolue(`/${c.slug}`);
    const description = c.seo_description || c.resume || c.geo_resume || '';
    const motsCles = (c.seo_mots_cles || '').split(',').map((x) => x.trim()).filter(Boolean).join(', ') || undefined;
    const image = absolue(c.seo_image || (c.type === 'article' ? c.image : '')) || undefined;
    const editeur = { '@type': 'Organization', name: SITE_NAME, url: absolue('/'), logo: absolue(OG_IMAGE) };
    const principal =
        c.type === 'article'
            ? {
                  '@type': 'BlogPosting',
                  headline: c.seo_titre || c.titre,
                  description,
                  abstract: c.geo_resume || undefined,
                  keywords: motsCles,
                  image,
                  datePublished: c.publie_le || undefined,
                  dateModified: c.maj_le || undefined,
                  author: { '@type': 'Organization', name: c.auteur || 'Zayado' },
                  publisher: editeur,
                  mainEntityOfPage: url,
                  url,
                  inLanguage: 'fr-FR',
              }
            : {
                  '@type': 'WebPage',
                  name: c.seo_titre || c.titre,
                  description,
                  abstract: c.geo_resume || undefined,
                  keywords: motsCles,
                  image,
                  dateModified: c.maj_le || undefined,
                  publisher: editeur,
                  url,
                  inLanguage: 'fr-FR',
              };
    const fil = [{ nom: 'Accueil', url: '/' }, ...(c.type === 'article' ? [{ nom: 'Blog', url: '/blog' }] : []), { nom: c.titre, url: `/${c.slug}` }];
    const graphes = [
        { '@context': 'https://schema.org', ...principal },
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: fil.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.nom, item: absolue(x.url) })),
        },
    ];
    if (c.geo_faq?.length) {
        graphes.push({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: c.geo_faq.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.reponse } })),
        });
    }
    return graphes;
}

/** JSON sûr dans une balise <script> : « < » échappé, le contenu ne peut pas fermer la balise. */
export const jsonDansScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
