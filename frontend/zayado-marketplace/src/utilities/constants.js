export const DEFAULT_PAGE_SIZE = 10;

/**
 * Data source for the template.
 * NOTE: This template currently supports Strapi CMS only.
 * Hooks and services expect the Strapi 5 response shape: entry fields sit
 * directly on the entry (no `attributes` wrapper) and relations/media are
 * returned inline rather than under a nested `data` key. The `{ data, meta }`
 * envelope around list responses is unchanged from Strapi 4.
 */
export const STRAPI = 'STRAPI';
export const APP_DATA_SET = STRAPI;
