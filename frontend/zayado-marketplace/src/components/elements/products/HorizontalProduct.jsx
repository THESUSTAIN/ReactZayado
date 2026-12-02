import React from 'react';
import Link from 'next/link';
import useProduct from '~/hooks/useProduct';

const HorizontalProduct = ({ product }) => {
    const { thumbnailImage, price, title, vendeur } = useProduct(product, product.id);
    return (
        <div className="ps-product--horizontal">
            <div className="ps-product__thumbnail">
                <Link href={`/product/${product.id}`} aria-label={product.title}>
                    {thumbnailImage}
                </Link>
            </div>
            <div className="ps-product__content">
                {title}
                {vendeur}
                {price}
            </div>
        </div>
    );
};

export default HorizontalProduct;
