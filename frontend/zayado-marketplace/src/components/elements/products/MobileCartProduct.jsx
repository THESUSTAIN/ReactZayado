'use client';
import React from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import useProduct from '~/hooks/useProduct';
import useEcomerce from '~/hooks/useEcomerce';
import { prix } from '~/zayado/format';

const MobileCartProduct = ({ product }) => {
    const { thumbnailImage, title } = useProduct(product, product.id);
    const cartItems = useSelector(({ ecomerce }) => ecomerce.cartItems) || [];
    const { remplacer } = useEcomerce();
    return (
        <div className="ps-product--cart-mobile">
            <div className="ps-product__thumbnail">
                <Link href={`/product/${product.id}`} aria-label={product.title}>
                    {thumbnailImage}
                </Link>
            </div>
            <div className="ps-product__content">
                <a
                    className="ps-product__remove"
                    href="#"
                    aria-label={`Retirer ${product.title}`}
                    onClick={(e) => {
                        e.preventDefault();
                        remplacer(cartItems.filter((i) => i.id !== product.id), 'cart');
                    }}>
                    <i className="icon-cross" />
                </a>
                {title}
                {product.product_store && (
                    <p>
                        <strong>Vendu par :</strong> {product.product_store.title}
                    </p>
                )}
                <small>
                    {product.quantity || 1} × {prix(product.price)}
                </small>
            </div>
        </div>
    );
};

export default MobileCartProduct;
