import { listerBoutiques, lireBoutique } from '~/services/zayado/catalogue';

export const getStrapiStoresService = async (queryRaw) => {
    try {
        return await listerBoutiques(queryRaw);
    } catch (e) {
        return { data: [], meta: null };
    }
};

export const getStrapiStoreBySlugService = async (slug) => {
    try {
        return await lireBoutique(slug);
    } catch (e) {
        return null;
    }
};
