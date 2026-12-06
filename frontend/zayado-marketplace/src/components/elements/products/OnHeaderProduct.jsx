import React from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { notification } from 'antd';
import useProduct from '~/hooks/useProduct';
import useEcomerce from '~/hooks/useEcomerce';
import { exigeCreneau } from '~/zayado/rendezvous';

const OnHeaderProduct = ({ product }) => {
    const ecomerce = useSelector(({ ecomerce }) => ecomerce);
    const { thumbnailImage, price, title } = useProduct(product, product.id);
    const { addItem } = useEcomerce();

    function handleAddItemToCart(e) {
        e.preventDefault();
        if (product.is_out_of_stock) return;
        if (exigeCreneau(product)) {
            window.location.assign(`/product/${product.id}#creneaux`);
            return;
        }
        addItem({ id: product.id, quantity: 1 }, ecomerce.cartItems, 'cart');
        notification.success({ message: 'Ajouté au panier', description: product.title, duration: 3 });
    }

    return (
        <div className="ps-product--header-sticky">
            <div className="ps-product__thumbnail">
                <Link href={`/product/${product.id}`}>
                    {thumbnailImage}
                </Link>
            </div>
            <div className="ps-product__wrapper">
                <div className="ps-product__content">{title}</div>
                <div className="ps-product__shopping">
                    {price}
                    <a
                        className="ps-btn"
                        href="#"
                        aria-disabled={Boolean(product.is_out_of_stock)}
                        onClick={(e) => handleAddItemToCart(e)}>
                        {product.is_out_of_stock ? 'Épuisé' : 'Ajouter au panier'}
                    </a>
                </div>
            </div>
        </div>
    );
};

export default OnHeaderProduct;
