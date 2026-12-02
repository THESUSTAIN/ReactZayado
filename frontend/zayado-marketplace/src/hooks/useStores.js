import { useCallback } from 'react';
import useStrapiCollection from '~/hooks/useStrapiCollection';

export default function useStores() {
    const { loading, error, data: stores, meta, detail: store, fetchEntries, fetchBySlug } =
        useStrapiCollection('product-stores');

    const getStores = useCallback(
        (query) => fetchEntries(query),
        [fetchEntries]
    );

    const getStore = useCallback(
        (slug) => fetchBySlug(slug),
        [fetchBySlug]
    );

    return {
        loading,
        error,
        stores,
        store: store || null,
        meta,
        getStores,
        getStore,
    };
}
