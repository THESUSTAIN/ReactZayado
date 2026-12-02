import { useCallback, useEffect } from 'react';
import { GET_PRODUCT_BRAND_ENTRIES_QUERY } from '~/services/queries/strapiQueries';
import useStrapiCollection from '~/hooks/useStrapiCollection';

export default function useProductBrand(slug) {
    const { loading, error, data: brands, detail: brandDetails, fetchEntries, fetchBySlug } =
        useStrapiCollection('product-brands');

    const getStrapiBrand = useCallback(
        () => fetchBySlug(slug, GET_PRODUCT_BRAND_ENTRIES_QUERY),
        [slug, fetchBySlug]
    );

    const getBrands = useCallback(
        () => fetchEntries(GET_PRODUCT_BRAND_ENTRIES_QUERY),
        [fetchEntries]
    );

    useEffect(() => {
        if (slug) {
            getStrapiBrand();
        }
    }, [slug]);

    return {
        loading,
        error,
        brands,
        brandDetails: brandDetails || null,
        getBrands,
    };
}
