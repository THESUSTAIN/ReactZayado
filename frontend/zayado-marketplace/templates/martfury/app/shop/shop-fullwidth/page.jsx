'use client';
import React, { Suspense } from 'react';
import ShopBanner from '~/components/partials/shop/ShopBanner';
import ShopBrands from '~/components/partials/shop/ShopBrands';
import ShopCategories from '~/components/partials/shop/ShopCategories';
import BreadCrumb from '~/components/elements/BreadCrumb';
import ShopItems from '~/components/partials/shop/ShopItems';
import ProductGroupByCarousel from '~/components/partials/product/ProductGroupByCarousel';
import PageContainer from '~/components/layouts/PageContainer';
import Newletters from '~/components/partials/commons/Newletters';
import SkeletonProduct from '~/components/elements/skeletons/SkeletonProduct';

const ShopFullwidthPage = () => {
    const breadCrumb = [
        {
            text: 'Home',
            url: '/',
        },
        {
            text: 'Shop layout fullwidth',
        },
    ];
    return (
        <PageContainer title="Shop layout fullwidth">
            <div className="ps-page--shop">
                <BreadCrumb breacrumb={breadCrumb} layout="fullwidth" />
                <div className="ps-container">
                    <ShopBanner />
                    <ShopBrands />
                    <ShopCategories />
                    <ProductGroupByCarousel
                        layout="fullwidth"
                        collectionSlug="hot-new-arrivals"
                        title="Best Sale Items"
                    />
                    <ProductGroupByCarousel
                        layout="fullwidth"
                        collectionSlug="hot-new-arrivals"
                        title="Recommended Items"
                    />
                    <Suspense fallback={<SkeletonProduct />}>
                        <ShopItems columns={6} pageSize={18} />
                    </Suspense>
                </div>
            </div>
            <Newletters />
        </PageContainer>
    );
};
export default ShopFullwidthPage;
