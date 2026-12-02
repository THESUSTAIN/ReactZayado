import { useCallback, useEffect } from 'react';
import { GET_CATEGORY_ENTRIES_QUERY } from '~/services/queries/strapiQueries';
import useStrapiCollection from '~/hooks/useStrapiCollection';

export default function useProducCategory(slug) {
    const { loading, error, data: categories, detail, fetchEntries, fetchBySlug } =
        useStrapiCollection('product-categories');

    // Fetch the single category matching the slug (for the category detail page)
    const getStrapiCategory = useCallback(
        () => fetchBySlug(slug, GET_CATEGORY_ENTRIES_QUERY),
        [slug, fetchBySlug]
    );

    // Fetch the full list of categories (for widgets / dropdowns)
    const getCategories = useCallback(
        () => fetchEntries(GET_CATEGORY_ENTRIES_QUERY),
        [fetchEntries]
    );

    useEffect(() => {
        if (slug) {
            getStrapiCategory();
        }
    }, [slug]);

    return {
        loading,
        error,
        categoryDetails: detail || null,
        categories,
        getStrapiCategory,
        getCategories,
    };
}
