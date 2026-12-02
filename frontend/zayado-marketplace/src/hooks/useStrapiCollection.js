import { useCallback, useState } from 'react';
import {
    getStrapiEntriesService,
    getStrapiEntryByIdService,
    getStrapiEntryBySlugService,
} from '~/services/strapi/strapiQueryServices';

/**
 * Generic hook for fetching Strapi collections.
 * Encapsulates the common pattern: loading → fetch → setData → done.
 *
 * The `error` flag lets the UI distinguish a genuine failure (network / server /
 * misconfigured backend) from a successful-but-empty result. This is useful for
 * buyers who plug in their own Strapi instance.
 *
 * @param {string} collectionType - Strapi collection type (e.g. 'products', 'posts')
 * @returns {object} { loading, error, data, meta, detail, fetchEntries, fetchById, fetchBySlug }
 */
export default function useStrapiCollection(collectionType) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const [data, setData] = useState([]);
    const [meta, setMeta] = useState(null);
    const [detail, setDetail] = useState(null);

    const fetchEntries = useCallback(
        async (query) => {
            setLoading(true);
            setError(false);
            try {
                const response = await getStrapiEntriesService(
                    collectionType,
                    query
                );
                setData(response.data || []);
                setMeta(response.meta || null);
                return response;
            } catch (err) {
                setError(true);
                setData([]);
                setMeta(null);
                return { data: [], meta: null };
            } finally {
                setLoading(false);
            }
        },
        [collectionType]
    );

    const fetchById = useCallback(
        async (id, query) => {
            setLoading(true);
            setError(false);
            try {
                const response = await getStrapiEntryByIdService(
                    collectionType,
                    id,
                    query
                );
                setDetail(response);
                return response;
            } catch (err) {
                setError(true);
                setDetail(null);
                return null;
            } finally {
                setLoading(false);
            }
        },
        [collectionType]
    );

    const fetchBySlug = useCallback(
        async (slug, query) => {
            setLoading(true);
            setError(false);
            try {
                const response = await getStrapiEntryBySlugService(
                    collectionType,
                    slug,
                    query
                );
                setDetail(response);
                return response;
            } catch (err) {
                setError(true);
                setDetail(null);
                return null;
            } finally {
                setLoading(false);
            }
        },
        [collectionType]
    );

    return {
        loading,
        error,
        data,
        meta,
        detail,
        fetchEntries,
        fetchById,
        fetchBySlug,
    };
}
