'use client';
import React, { useEffect, useMemo } from 'react';
import { ProductGroupWithCarousel } from '~/components/partials/product/ProductGroupWithCarousel';
import useGetProducts from '~/hooks/useGetProducts';

/** « Dans le même rayon » : autres produits en ligne du rayon de la fiche (section masquée si aucun). */
const RelatedProduct = ({ product, boxed }) => {
    const { loading, products: tous, getStrapiProducts } = useGetProducts();
    const rayon = product?.product_categories?.[0]?.slug;

    useEffect(() => {
        if (rayon) getStrapiProducts({ pagination: { pageSize: 13 }, filters: { product_categories: { slug: { $eq: rayon } } } });
    }, [rayon, getStrapiProducts]);

    const products = useMemo(() => tous.filter((p) => p.id !== product?.id).slice(0, 12), [tous, product]);
    if (loading || products.length === 0) return null;
    return (
        <div className={`ps-section--default ps-related-products ${boxed ? 'boxed' : ''}`}>
            <div className="ps-section__header">
                <h3>Dans le même rayon</h3>
            </div>
            <div className="ps-section__content">
                <ProductGroupWithCarousel products={products} fullwidth />
            </div>
        </div>
    );
};

export default RelatedProduct;
