/** /robots.txt : la vitrine s'indexe, pas les espaces privés ; le plan du site liste pages et articles du CMS. */
import { SITE_URL } from '~/utilities/seo/RoutePathsSEO';

export default function robots() {
    return {
        rules: [{ userAgent: '*', allow: '/', disallow: ['/account/', '/espace-admin', '/espace-client', '/espace-vendeur', '/api/', '/auth/'] }],
        sitemap: `${SITE_URL.replace(/\/$/, '')}/sitemap.xml`,
    };
}
