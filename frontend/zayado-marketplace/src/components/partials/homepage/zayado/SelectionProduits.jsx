'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import SkeletonProduct from '~/components/elements/skeletons/SkeletonProduct';
import { ProductGroupWithCarousel } from '~/components/partials/product/ProductGroupWithCarousel';
import useGetProducts from '~/hooks/useGetProducts';
import { generateTempArray } from '~/utilities/common-helpers';

/**
 * Carrousel de produits Martfury alimenté par le catalogue : nouveautés, petits prix ou un rayon.
 * Section masquée si elle ne contient aucun produit.
 */
export default function SelectionProduits({ titre, tri = 'recent', categorie, lienTout = '/shop', taille = 12 }) {
    const { loading, error, products, getStrapiProducts } = useGetProducts();
    useEffect(() => {
        getStrapiProducts({
            tri,
            pagination: { pageSize: taille },
            filters: categorie ? { product_categories: { slug: { $eq: categorie } } } : {},
        });
    }, [tri, categorie, taille, getStrapiProducts]);

    if (!loading && (error || products.length === 0)) return null;
    return (
        <div className="ps-product-list">
            <div className="ps-container">
                <div className="ps-section__header">
                    <h3>{titre}</h3>
                    <ul className="ps-section__links">
                        <li>
                            <Link href={lienTout}>Tout voir</Link>
                        </li>
                    </ul>
                </div>
                <div className="ps-section__content">
                    {loading ? (
                        <div className="row">
                            {generateTempArray(6).map((i) => (
                                <div className="col-xl-2 col-lg-3 col-sm-3 col-6" key={i}>
                                    <SkeletonProduct />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <ProductGroupWithCarousel products={products} fullwidth />
                    )}
                </div>
            </div>
        </div>
    );
}
