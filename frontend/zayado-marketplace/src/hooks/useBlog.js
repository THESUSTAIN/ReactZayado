import { useCallback } from 'react';
import useStrapiCollection from '~/hooks/useStrapiCollection';

export default function useBlog() {
    const { loading, error, data: posts, meta, detail: post, fetchEntries, fetchBySlug } =
        useStrapiCollection('posts');

    const getPosts = useCallback(
        (queryRaw) => fetchEntries(queryRaw || { populate: '*' }),
        [fetchEntries]
    );

    const getPost = useCallback(
        (slug) => fetchBySlug(slug),
        [fetchBySlug]
    );

    return {
        loading,
        error,
        posts,
        post: post || null,
        meta,
        getPosts,
        getPost,
    };
}
