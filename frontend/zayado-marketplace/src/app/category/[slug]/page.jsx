'use client';
import React, { Suspense, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import BreadCrumb from '~/components/elements/BreadCrumb';
import WidgetShopCategories from '~/components/shared/widgets/WidgetShopCategories';
import WidgetShopFilterByPriceRange from '~/components/shared/widgets/WidgetShopFilterByPriceRange';
import PageContainer from '~/components/layouts/PageContainer';
import ShopItems from '~/components/partials/shop/ShopItems';
import useProducCategory from '~/hooks/useProducCategory';

export default function CategoryPage() {
    const { slug } = useParams();
    const { loading, categoryDetails } = useProducCategory(slug);
    const nom = categoryDetails?.title;

    useEffect(() => {
        if (nom) document.title = `${nom} — Zayado Marketplace`;
    }, [nom]);

    return (
        <PageContainer>
            <div className="ps-page--shop">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Produits', url: '/shop' }, { text: nom || 'Rayon' }]} layout="fullwidth" />
                <div className="ps-container">
                    <div className="ps-layout--shop ps-shop--category">
                        <div className="ps-layout__left">
                            <WidgetShopCategories actif={slug} />
                            <Suspense fallback={null}>
                                <WidgetShopFilterByPriceRange categorie={slug} />
                            </Suspense>
                        </div>
                        <div className="ps-layout__right">
                            {!loading && !categoryDetails ? (
                                <div className="zy-vide" role="alert">
                                    <h3>Ce rayon ne contient aucun produit pour le moment</h3>
                                    <Link className="ps-btn" href="/shop">
                                        Voir tous les produits
                                    </Link>
                                </div>
                            ) : (
                                <>
                                    <h1 className="ps-shop__heading zy-titre-page">{nom || ' '}</h1>
                                    <Suspense fallback={null}>
                                        <ShopItems columns={4} pageSize={12} categorie={slug} />
                                    </Suspense>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
