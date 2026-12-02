import { useCallback } from 'react';
import useStrapiCollection from '~/hooks/useStrapiCollection';

export default function useBanner() {
    const { loading, error, data: banners, fetchEntries } =
        useStrapiCollection('banners');

    const getBannersBySlugs = useCallback(
        (slugs) =>
            fetchEntries({
                filters: { slug: { $in: slugs } },
                pagination: { pageSize: 25 },
                sort: ['id:desc'],
                populate: {
                    images: { populate: ['image'] },
                },
            }),
        [fetchEntries]
    );

    return {
        loading,
        error,
        banners,
        getBannersBySlugs,
    };
}
