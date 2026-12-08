'use client';
import React, { useEffect } from 'react';
import { useParams } from 'next/navigation';
import BreadCrumb from '~/components/elements/BreadCrumb';
import HeaderProduct from '~/components/shared/headers/HeaderProduct';
import HeaderDefault from '~/components/shared/headers/HeaderDefault';
import PageContainer from '~/components/layouts/PageContainer';
import HeaderMobileProduct from '~/components/shared/header-mobile/HeaderMobileProduct';
import useGetProducts from '~/hooks/useGetProducts';
import ModuleProduit from '~/page-builder/modules/ModuleProduit';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';

export default function ProductPage() {
    const { pid } = useParams();
    const { loading, error, getStrapiProduct, product } = useGetProducts();
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;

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

    return (
        <PageContainer
            header={
                <>
                    {product ? <HeaderProduct product={product} /> : <HeaderDefault />}
                    <HeaderMobileProduct />
                </>
            }>
            {avecBuilder ? null : <BreadCrumb breacrumb={fil} layout="fullwidth" />}
            <ZoneBuilder
                nomModule="Fiche produit"
                page={{ titre: product?.title || 'Produit' }}
                module={(reglages) => <ModuleProduit product={product} loading={loading} error={error} reglages={reglages} />}
            />
        </PageContainer>
    );
}
