'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Spin } from 'antd';
import { useDebounce } from 'ahooks';
import cx from 'classnames';
import { useRouter } from 'next/navigation';
import SearchResultProduct from '~/components/elements/products/SearchResultProduct';
import useGetProducts from '~/hooks/useGetProducts';
import useProducCategory from '~/hooks/useProducCategory';

/** Recherche dans la Marketplace : suggestions instantanées (5 produits) + recherche complète, éventuellement limitée
 *  à un rayon. Affichée sur les pages de l'espace Marketplace (la recherche globale est ailleurs : RechercheGlobale). */
const SearchHeader = ({ placeholder = 'Rechercher dans la Marketplace' }) => {
    const [mot, setMot] = useState('');
    const [rayon, setRayon] = useState('');
    const [ouvert, setOuvert] = useState(false);
    const motDiffere = useDebounce(mot.trim(), { wait: 350 });
    const { products, meta, loading, getStrapiProducts } = useGetProducts();
    const { categories, getCategories } = useProducCategory();
    const router = useRouter();

    useEffect(() => {
        getCategories();
    }, [getCategories]);

    useEffect(() => {
        if (motDiffere.length < 2) return;
        getStrapiProducts({ pagination: { pageSize: 5 }, filters: { title: { $contains: motDiffere } } });
        setOuvert(true);
    }, [motDiffere, getStrapiProducts]);

    function rechercher(e) {
        e.preventDefault();
        setOuvert(false);
        if (rayon && !mot.trim()) router.push(`/category/${rayon}`);
        else if (mot.trim()) router.push(`/search?keyword=${encodeURIComponent(mot.trim())}`);
    }

    const suggestions = ouvert && mot.trim().length >= 2 && !loading ? products : [];
    const total = meta?.pagination?.total || 0;

    return (
        <form className="ps-form--quick-search" onSubmit={rechercher} role="search" onBlur={() => setTimeout(() => setOuvert(false), 200)}>
            <div className="ps-form__categories">
                <select className="form-control" value={rayon} onChange={(e) => setRayon(e.target.value)} aria-label="Rayon">
                    <option value="">Tous les rayons</option>
                    {categories.map((c) => (
                        <option value={c.slug} key={c.slug}>
                            {c.title}
                        </option>
                    ))}
                </select>
            </div>
            <div className="ps-form__input">
                <input
                    className="form-control"
                    type="search"
                    value={mot}
                    placeholder={placeholder}
                    aria-label="Rechercher un produit dans la Marketplace"
                    onFocus={() => setOuvert(true)}
                    onChange={(e) => setMot(e.target.value)}
                />
                {mot !== '' && !loading && (
                    <span className="ps-form__action" role="button" aria-label="Effacer" onClick={() => setMot('')}>
                        <i className="icon icon-cross2" />
                    </span>
                )}
                {loading && (
                    <span className="ps-form__action">
                        <Spin size="small" />
                    </span>
                )}
            </div>
            <button type="submit" aria-label="Rechercher">
                <i className="icon-magnifier" />
            </button>
            {suggestions.length > 0 && (
                <div className={cx('ps-panel--search-result', 'active')}>
                    <div className="ps-panel__content">
                        {suggestions.map((item) => (
                            <SearchResultProduct product={item} key={item.id} />
                        ))}
                    </div>
                    {total > suggestions.length && (
                        <div className="ps-panel__footer text-center">
                            <Link href={`/search?keyword=${encodeURIComponent(mot.trim())}`}>Voir les {total} résultats</Link>
                        </div>
                    )}
                </div>
            )}
        </form>
    );
};

export default SearchHeader;
