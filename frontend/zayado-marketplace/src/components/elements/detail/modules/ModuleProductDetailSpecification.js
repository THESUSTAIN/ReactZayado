import React from 'react';
import Link from 'next/link';

const ModuleProductDetailSpecification = ({ product }) => {
    const rayon = product.product_categories?.[0];
    return (
        <div className="ps-product__specification">
            {product.sku && (
                <p>
                    <strong>Référence :</strong> {product.sku}
                </p>
            )}
            {rayon && (
                <p className="categories">
                    <strong>Rayon :</strong>
                    <Link href={`/category/${rayon.slug}`}>{rayon.title}</Link>
                </p>
            )}
        </div>
    );
};

export default ModuleProductDetailSpecification;
