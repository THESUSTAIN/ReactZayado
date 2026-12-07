/**
 * Vitrine Zayado (Martfury) — configuration Next.js.
 * - output « standalone » : image Docker légère (node server.js), voir Dockerfile.
 * - Les images produit sont des photos vendeur servies par l'API Zayado via /api (même origine) :
 *   affichées en <img loading="lazy">, sans optimiseur d'images Next.
 */
const ENTETES_SECURITE = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

// Anciennes adresses de la boutique Shopify (pages, Journal, politiques) → pages et articles du CMS.
// Fichier généré par bases_de_donnees/outils/import_contenus_shopify.py.
const REDIRECTIONS_SHOPIFY = require('./src/zayado/cms/redirections-shopify.json');
// Pages et articles du CMS sont servis à la racine (« /{adresse} », app/[...adresse]) : les anciennes adresses
// /page/{adresse} et /blog/{adresse} y redirigent. /blog (liste des articles) reste en place.
const ANCIENS_PREFIXES = [
    { source: '/page/:adresse+', destination: '/:adresse+' },
    { source: '/blog/:adresse+', destination: '/:adresse+' },
];

module.exports = {
    output: 'standalone',
    poweredByHeader: false,
    reactStrictMode: true,
    sassOptions: {
        silenceDeprecations: ['import', 'global-builtin', 'legacy-js-api', 'color-functions', 'if-function'],
    },
    eslint: { ignoreDuringBuilds: true },
    images: { unoptimized: true },
    async redirects() {
        return [...ANCIENS_PREFIXES, ...REDIRECTIONS_SHOPIFY].map(({ source, destination }) => ({ source, destination, permanent: true }));
    },
    async headers() {
        return [{ source: '/:path*', headers: ENTETES_SECURITE }];
    },
};
