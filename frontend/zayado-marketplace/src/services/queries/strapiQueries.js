import { DEFAULT_PAGE_SIZE } from '~/utilities/constants';

export const GET_CATEGORY_ENTRIES_QUERY = {
    populate: {
        products: {
            populate: {
                thumbnail: {
                    populate: '*',
                },
            },
        },
        images: {
            populate: '*',
        },
        product_categories: {
            populate: '*',
        },
    },
    pagination: {
        pageSize: DEFAULT_PAGE_SIZE,
    },
    sort: ['id:desc'],
};

export const GET_PRODUCT_BRAND_ENTRIES_QUERY = {
    populate: {
        products: {
            populate: {
                thumbnail: {
                    populate: '*',
                },
            },
        },
        images: {
            populate: '*',
        },
        product_categories: {
            populate: '*',
        },
    },
    pagination: {
        pageSize: DEFAULT_PAGE_SIZE,
    },
    sort: ['id:desc'],
};
