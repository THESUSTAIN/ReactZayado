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

module.exports = {
    output: 'standalone',
    poweredByHeader: false,
    reactStrictMode: true,
    sassOptions: {
        silenceDeprecations: ['import', 'global-builtin', 'legacy-js-api', 'color-functions', 'if-function'],
    },
    eslint: { ignoreDuringBuilds: true },
    images: { unoptimized: true },
    async headers() {
        return [{ source: '/:path*', headers: ENTETES_SECURITE }];
    },
};
