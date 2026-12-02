/**
 * Point d'entrée des données du template. Historiquement branché sur Strapi ; il délègue
 * désormais au catalogue public Zayado (services/zayado/catalogue.js) en gardant la même
 * signature, pour que les hooks et composants Martfury restent inchangés.
 *
 * Les erreurs réseau remontent à l'appelant (useStrapiCollection distingue ainsi une
 * vraie panne d'un résultat vide).
 */
import { lister, lireParId, lireParSlug } from '~/services/zayado/catalogue';

export const getStrapiEntriesService = async (collectionType, queryRaw) =>
    lister(collectionType, queryRaw || {});

export const getStrapiEntryByIdService = async (collectionType, id) =>
    lireParId(collectionType, id);

export const getStrapiEntryBySlugService = async (collectionType, slug) =>
    lireParSlug(collectionType, slug);
