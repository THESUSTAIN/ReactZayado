import React from 'react';
import { useSelector } from 'react-redux';
import { notification } from 'antd';
import useProduct from '~/hooks/useProduct';
import useEcomerce from '~/hooks/useEcomerce';
import { exigeCreneau } from '~/zayado/rendezvous';

const WideProductActions = ({ product }) => {
    const ecomerce = useSelector(({ ecomerce }) => ecomerce);
    const { price } = useProduct(product, product.id);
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

    function handleAddItemToWishlist(e) {
        e.preventDefault();
        addItem({ id: product.id }, ecomerce.wishlistItems, 'wishlist');
        notification.success({ message: 'Ajouté à vos favoris', description: product.title, duration: 3 });
    }

    function handleAddItemToCompare(e) {
        e.preventDefault();
        addItem({ id: product.id }, ecomerce.compareItems, 'compare');
        notification.success({ message: 'Ajouté au comparateur', description: product.title, duration: 3 });
    }

    return (
        <div className="ps-product__shopping">
            {price}
            <a
                className="ps-btn"
                href="#"
                aria-disabled={Boolean(product.is_out_of_stock)}
                onClick={(e) => handleAddItemToCart(e)}>
                {product.is_out_of_stock ? 'Épuisé' : 'Ajouter au panier'}
            </a>
            <ul className="ps-product__actions">
                <li>
                    <a href="#" onClick={(e) => handleAddItemToWishlist(e)}>
                        <i className="icon-heart" /> Favoris
                    </a>
                </li>
                <li>
                    <a href="#" onClick={(e) => handleAddItemToCompare(e)}>
                        <i className="icon-chart-bars" /> Comparer
                    </a>
                </li>
            </ul>
        </div>
    );
};

export default WideProductActions;
