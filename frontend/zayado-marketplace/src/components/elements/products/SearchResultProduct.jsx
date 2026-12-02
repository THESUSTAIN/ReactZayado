import React from 'react';
import Link from 'next/link';
import useProduct from '~/hooks/useProduct';

const SearchResultProduct = ({ product }) => {
    const { thumbnailImage, price, title } = useProduct(product, product.id);

    return (
        <div className="ps-product ps-product--wide ps-product--search-result">
            <div className="ps-product__thumbnail">
                <Link href={`/product/${product.id}`}>
                    {thumbnailImage}
                </Link>
            </div>
            <div className="ps-product__content">
                {title}
                {price}
            </div>
        </div>
    );
};
export default SearchResultProduct;
