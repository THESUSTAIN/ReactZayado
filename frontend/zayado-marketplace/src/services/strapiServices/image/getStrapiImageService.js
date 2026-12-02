import { urlImage } from '~/services/zayado/catalogue';

/**
 * Adresse d'une image produit : photo vendeur Zayado (servie par la même origine via /api)
 * ou lien externe saisi par le vendeur. Sans image : visuel neutre du template.
 */
export const getStrapiImageURL = (source) => {
    const url = urlImage(source?.url);
    return url || '/static/img/products/martfury-product-placeholder.svg';
};
