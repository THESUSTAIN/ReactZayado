import React from 'react';
import Link from 'next/link';
import WideProductActions from '~/components/elements/products/modules/WideProductActions';
import useProduct from '~/hooks/useProduct';

const WideProduct = ({ product }) => {
    const { thumbnailImage, title, badge } = useProduct(product, product.id);
    return (
        <div className="ps-product ps-product--wide">
            <div className="ps-product__thumbnail">
                <Link href={`/product/${product.id}`} aria-label={product.title}>
                    {thumbnailImage}
                </Link>
                {badge()}
            </div>
            <div className="ps-product__container">
                <div className="ps-product__content">
                    {title}
                    {product.product_store && (
                        <p className="ps-product__vendor">
                            Vendu par <Link href={`/store/${product.product_store.slug}`}>{product.product_store.title}</Link>
                        </p>
                    )}
                    {product.summary && <p className="ps-product__desc zy-resume">{product.summary}</p>}
                </div>
                <WideProductActions product={product} />
            </div>
        </div>
    );
};

export default WideProduct;
