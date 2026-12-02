import React from 'react';
import Link from 'next/link';
import ProductActions from '~/components/elements/products/modules/ProductActions';
import useProduct from '~/hooks/useProduct';

const Product = ({ product }) => {
    const { thumbnailImage, price, badge, title, vendeur } = useProduct(product, product.id);
    return (
        <div className="ps-product">
            <div className="ps-product__thumbnail">
                <Link href={`/product/${product.id}`} aria-label={product.title}>
                    {thumbnailImage}
                </Link>
                {badge()}
                <ProductActions product={product} />
            </div>
            <div className="ps-product__container">
                {vendeur}
                <div className="ps-product__content">
                    {title}
                    {price}
                </div>
                <div className="ps-product__content hover">
                    {title}
                    {price}
                </div>
            </div>
        </div>
    );
};

export default Product;
