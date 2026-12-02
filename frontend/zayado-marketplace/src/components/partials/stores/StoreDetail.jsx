'use client';
import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useDebounce } from 'ahooks';
import { Spin } from 'antd';
import ModuleStoreInformation from '~/components/partials/stores/modules/ModuleStoreInformation';
import ShopItems from '~/components/partials/shop/ShopItems';
import useStores from '~/hooks/useStores';

const StoreDetail = () => {
    const { slug } = useParams();
    const { loading, store, getStore } = useStores();
    const [mot, setMot] = useState('');
    const recherche = useDebounce(mot.trim(), { wait: 350 });

    useEffect(() => {
        getStore(slug);
    }, [slug, getStore]);

    useEffect(() => {
        if (store?.title) document.title = `${store.title} — Zayado Marketplace`;
    }, [store]);

    if (loading && !store) {
        return (
            <div className="container py-5 text-center">
                <Spin />
            </div>
        );
    }
    if (!store) {
        return (
            <div className="container zy-vide" role="alert">
                <h3>Cette boutique n'est pas disponible</h3>
                <Link className="ps-btn" href="/stores">
                    Voir les boutiques
                </Link>
            </div>
        );
    }
    return (
        <div className="ps-vendor-store">
            <div className="container">
                <div className="ps-section__container">
                    <div className="ps-section__left">
                        <ModuleStoreInformation store={store} />
                    </div>
                    <div className="ps-section__right">
                        <div className="ps-block--vendor-filter">
                            <div className="ps-block__left" />
                            <div className="ps-block__right">
                                <form className="ps-form--search" onSubmit={(e) => e.preventDefault()} role="search">
                                    <input
                                        className="form-control"
                                        type="search"
                                        value={mot}
                                        onChange={(e) => setMot(e.target.value)}
                                        placeholder="Rechercher dans cette boutique"
                                        aria-label="Rechercher dans cette boutique"
                                    />
                                    <button type="submit" aria-label="Rechercher">
                                        <i className="fa fa-search" />
                                    </button>
                                </form>
                            </div>
                        </div>
                        <Suspense fallback={null}>
                            <ShopItems columns={3} pageSize={12} boutique={slug} q={recherche || undefined} />
                        </Suspense>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default StoreDetail;
