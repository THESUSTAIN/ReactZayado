import { useCallback } from 'react';
import { DEFAULT_QUERY_GET_PRODUCT } from '~/services/queries/productStrapiQueries';
import useStrapiCollection from '~/hooks/useStrapiCollection';

export default function useGetProducts() {
    const { loading, error, data: products, meta, detail: product, fetchEntries, fetchById } =
        useStrapiCollection('products');

    const getStrapiProducts = useCallback(
        (queryRaw) => fetchEntries(queryRaw),
        [fetchEntries]
    );

    const getStrapiProduct = useCallback(
        (id) => fetchById(id, DEFAULT_QUERY_GET_PRODUCT),
        [fetchById]
    );

    return {
        loading,
        error,
        product,
        products,
        meta,
        getStrapiProducts,
        getStrapiProduct,
    };
}
