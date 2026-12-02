'use client';
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import ShopItems from '~/components/partials/shop/ShopItems';
import WidgetShopCategories from '~/components/shared/widgets/WidgetShopCategories';
import WidgetShopFilterByPriceRange from '~/components/shared/widgets/WidgetShopFilterByPriceRange';
import PageContainer from '~/components/layouts/PageContainer';

export default function Page() {
    return (
        <PageContainer>
            <div className="ps-page--shop">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Tous les produits' }]} layout="fullwidth" />
                <div className="ps-container">
                    <div className="ps-layout--shop">
                        <div className="ps-layout__left">
                            <WidgetShopCategories />
                            <Suspense fallback={null}>
                                <WidgetShopFilterByPriceRange />
                            </Suspense>
                        </div>
                        <div className="ps-layout__right">
                            <h1 className="ps-shop__heading zy-titre-page">Tous les produits</h1>
                            <Suspense fallback={null}>
                                <ShopItems columns={4} pageSize={12} />
                            </Suspense>
                        </div>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
