import { prix } from '~/zayado/format';
import React from 'react';
import Link from 'next/link';
import useProduct from '~/hooks/useProduct';

const OnCartProduct = ({ product, children }) => {
    const { thumbnailImage } = useProduct(product, product.id);

    return (
        <div className="ps-product--cart-mobile">
            <div className="ps-product__thumbnail">
                <Link href={`/product/${product.id}`}>
                    {thumbnailImage}
                </Link>
            </div>
            <div className="ps-product__content">
                {product.title}
                <p>
                    <small>
                        {product.quantity} × {prix(product.price)}
                    </small>
                </p>
                {children}
            </div>
        </div>
    );
};

export default OnCartProduct;
