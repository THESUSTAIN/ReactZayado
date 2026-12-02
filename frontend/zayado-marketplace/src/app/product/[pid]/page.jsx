'use client';
import React, { useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SkeletonProductDetail from '~/components/elements/skeletons/SkeletonProductDetail';
import BreadCrumb from '~/components/elements/BreadCrumb';
import ProductDetailFullwidth from '~/components/elements/detail/ProductDetailFullwidth';
import RelatedProduct from '~/components/partials/product/RelatedProduct';
import HeaderProduct from '~/components/shared/headers/HeaderProduct';
import HeaderDefault from '~/components/shared/headers/HeaderDefault';
import PageContainer from '~/components/layouts/PageContainer';
import HeaderMobileProduct from '~/components/shared/header-mobile/HeaderMobileProduct';
import useGetProducts from '~/hooks/useGetProducts';
import ProductWidgets from '~/components/partials/product/ProductWidgets';

export default function ProductPage() {
    const { pid } = useParams();
    const { loading, error, getStrapiProduct, product } = useGetProducts();

    useEffect(() => {
        getStrapiProduct(pid);
    }, [pid, getStrapiProduct]);

    useEffect(() => {
        if (product?.title) document.title = `${product.title} — Zayado Marketplace`;
    }, [product]);

    const rayon = product?.product_categories?.[0];
    const fil = [
        { text: 'Accueil', url: '/' },
        { text: 'Produits', url: '/shop' },
        ...(rayon ? [{ text: rayon.title, url: `/category/${rayon.slug}` }] : []),
        { text: product?.title || 'Produit' },
    ];

    let contenu;
    if (loading) contenu = <SkeletonProductDetail />;
    else if (product) contenu = <ProductDetailFullwidth product={product} />;
    else
        contenu = (
            <div className="zy-vide" role="alert">
                <h3>{error ? 'Le produit ne peut pas être affiché pour le moment' : "Ce produit n'est pas ou plus en vente"}</h3>
                <Link className="ps-btn" href="/shop">
                    Voir les autres produits
                </Link>
            </div>
        );

    return (
        <PageContainer
            header={
                <>
                    {product ? <HeaderProduct product={product} /> : <HeaderDefault />}
                    <HeaderMobileProduct />
                </>
            }>
            <BreadCrumb breacrumb={fil} layout="fullwidth" />
            <div className="ps-page--product">
                <div className="ps-container">
                    <div className="ps-page__container">
                        <div className="ps-page__left">{contenu}</div>
                        <div className="ps-page__right">
                            <ProductWidgets product={product} />
                        </div>
                    </div>
                    {product && <RelatedProduct product={product} />}
                </div>
            </div>
        </PageContainer>
    );
}
