import { useCallback, useEffect } from 'react';
import { DEFAULT_PAGE_SIZE } from '~/utilities/constants';
import useStrapiCollection from '~/hooks/useStrapiCollection';

export default function useGetProducCollection(collectionSlug) {
    const { loading: collectionLoading, error: collectionError, data, fetchEntries } =
        useStrapiCollection('product-collections');

    const getStrapiCollection = useCallback(async () => {
        const query = {
            filters: {
                slug: { $eq: collectionSlug },
            },
            pagination: { pageSize: DEFAULT_PAGE_SIZE },
            sort: ['id:desc'],
            populate: {
                products: {
                    populate: {
                        thumbnail: { populate: '*' },
                        images: { populate: '*' },
                    },
                },
            },
        };
        await fetchEntries(query);
    }, [collectionSlug, fetchEntries]);

    useEffect(() => {
        if (collectionSlug) {
            getStrapiCollection();
        }
    }, [collectionSlug]);

    const collectionDetail = data.length > 0 ? data[0] : null;

    return {
        collectionLoading,
        collectionError,
        collectionDetail,
        getStrapiCollection,
    };
}
