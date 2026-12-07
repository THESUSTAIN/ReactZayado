// Adresse publique de la vitrine (canonique, Open Graph). NEXT_PUBLIC_SITE_URL en production.
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
export const SITE_NAME = 'Zayado Marketplace';
export const AUTHOR = 'Zayado';
export const CREATOR_ID = 'Zayado';

export const OG_IMAGE = '/static/img/og-zayado.png';

const DEFAULT_HEAD_DATA = {
    title: 'Zayado Marketplace — des produits choisis, vendus par des boutiques indépendantes',
    desc: 'Parcourez les produits des boutiques indépendantes de la communauté Zayado et commandez directement auprès des vendeurs.',
    canonical: '/',
    isIndexed: true,
    followLinks: true,
    lastmod: '2026-12-02',
    priority: 0.2,
};

const mainHeadData = {
    '/': DEFAULT_HEAD_DATA,
    '/shop': {
        ...DEFAULT_HEAD_DATA,
        title: 'Tous les produits — Zayado Marketplace',
        desc: 'Tous les produits en vente sur la marketplace Zayado, par rayon, boutique et prix.',
        canonical: '/shop',
    },
    '/stores': {
        ...DEFAULT_HEAD_DATA,
        title: 'Les boutiques — Zayado Marketplace',
        desc: 'Les boutiques indépendantes présentes sur la marketplace Zayado.',
        canonical: '/stores',
    },
    '/blog': {
        ...DEFAULT_HEAD_DATA,
        title: 'Le blog — Zayado Marketplace',
        desc: 'Conseils, nouveautés et portraits des boutiques de la marketplace Zayado.',
        canonical: '/blog',
    },
    '/vendor/become-a-vendor': {
        ...DEFAULT_HEAD_DATA,
        title: 'Vendre sur Zayado — Zayado Marketplace',
        desc: 'Ouvrez votre boutique sur la marketplace Zayado : fiches produits, suivi des ventes et reversements.',
        canonical: '/vendor/become-a-vendor',
    },
    '/account': {
        ...DEFAULT_HEAD_DATA,
        title: 'Mon compte — Zayado Marketplace',
        canonical: '/account/user-information',
        isIndexed: false,
        followLinks: false,
    },
    UNDEFINED: DEFAULT_HEAD_DATA,
};

export default function getHeadData(path) {
    return mainHeadData[path] ?? mainHeadData['UNDEFINED'];
}

export const generatePageMetadata = (seoData) => ({
    title: seoData.title,
    description: seoData.desc,
    metadataBase: new URL(SITE_URL),
    generator: AUTHOR,
    applicationName: SITE_NAME,
    referrer: 'origin-when-cross-origin',
    keywords: ['marketplace', 'Zayado', 'boutiques indépendantes', 'créateurs'],
    authors: [{ name: AUTHOR }, { name: AUTHOR, url: SITE_URL }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    robots: {
        index: seoData.isIndexed,
        follow: seoData.followLinks,
        nocache: true,
        googleBot: {
            index: seoData.isIndexed,
            follow: seoData.followLinks,
            noimageindex: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
        },
    },
    alternates: {
        canonical: seoData.canonical,
    },

    twitter: {
        card: 'summary_large_image',
        title: seoData.title,
        description: seoData.desc,
        creator: AUTHOR,
        creatorId: CREATOR_ID,
        images: [OG_IMAGE],
    },

    openGraph: {
        title: seoData.title,
        description: seoData.desc,
        url: seoData.canonical,
        siteName: SITE_NAME,
        images: [
            {
                url: OG_IMAGE,
                width: 1200,
                height: 630,
                alt: SITE_NAME,
            },
        ],
        type: 'website',
    },
});

export function getIndexedPaths() {
    let res = [];
    Object.keys(mainHeadData).forEach((key) => {
        if (mainHeadData[key].isIndexed) res.push(mainHeadData[key]);
    });
    return res;
}
