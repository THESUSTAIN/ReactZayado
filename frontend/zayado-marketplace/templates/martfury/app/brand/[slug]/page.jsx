'use client';
import React, { useMemo } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import WidgetShopCategories from '~/components/shared/widgets/WidgetShopCategories';
import WidgetShopBrands from '~/components/shared/widgets/WidgetShopBrands';
import WidgetShopFilterByPriceRange from '~/components/shared/widgets/WidgetShopFilterByPriceRange';
import { useParams } from 'next/navigation';
import { Empty } from 'antd';
import ProductItems from '~/components/partials/product/ProductItems';
import PageContainer from '~/components/layouts/PageContainer';
import Newletters from '~/components/partials/commons/Newletters';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import SkeletonProduct from '~/components/elements/skeletons/SkeletonProduct';
import { generateTempArray } from '~/utilities/common-helpers';
import useProductBrand from '~/hooks/useProductBrand';

export default function Page() {
    const { slug } = useParams();
    const { loading, brandDetails } = useProductBrand(slug);

    const breadCrumb = [
        {
            text: 'Home',
            url: '/',
        },
        {
            text: 'Shop',
            url: '/',
        },
        {
            text: brandDetails?.title || 'Product brand',
        },
    ];
    const products = useMemo(() => {
        if (!brandDetails) return [];
        return brandDetails.products;
    }, [brandDetails]);

    //Views

    const productContent = useMemo(() => {
        if (loading) {
            return (
                <div className="row">
                    {generateTempArray(6).map((i) => (
                        <div
                            className="col-xl-3 col-lg-4 col-md-6 col-sm-6 col-6"
                            key={i}>
                            <SkeletonProduct />
                        </div>
                    ))}
                </div>
            );
        }
        if (products.length > 0) {
            return <ProductItems columns={4} products={products} />;
        }
        return <Empty description="No products found" />;
    }, [loading, products]);

    return (
        <PageContainer
            footer={<FooterDefault />}
            title={brandDetails?.title || 'Product brand'}>
            <div className="ps-page--shop">
                <BreadCrumb breacrumb={breadCrumb} />
                <div className="container">
                    <div className="ps-layout--shop ps-shop--category">
                        <div className="ps-layout__left">
                            <WidgetShopCategories />
                            <WidgetShopBrands />
                            <WidgetShopFilterByPriceRange />
                        </div>
                        <div className="ps-layout__right">
                            <h3 className="ps-shop__heading">
                                {brandDetails?.title || 'Product brand'}
                            </h3>
                            {productContent}
                        </div>
                    </div>
                </div>
            </div>
            <Newletters layout="container" />
        </PageContainer>
    );
}
