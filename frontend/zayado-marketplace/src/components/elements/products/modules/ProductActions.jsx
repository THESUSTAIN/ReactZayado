'use client';
import React, { useState } from 'react';
import { Modal, notification } from 'antd';
import { useSelector } from 'react-redux';
import ProductDetailQuickView from '~/components/elements/detail/ProductDetailQuickView';
import useEcomerce from '~/hooks/useEcomerce';
import { exigeCreneau } from '~/zayado/rendezvous';

const ProductActions = ({ product }) => {
    const ecomerce = useSelector(({ ecomerce }) => ecomerce);
    const [isQuickView, setIsQuickView] = useState(false);
    const { addItem } = useEcomerce();
    const epuise = Boolean(product.is_out_of_stock);

    function ajouterAuPanier(e) {
        e.preventDefault();
        if (epuise) return;
        if (exigeCreneau(product)) {
            window.location.assign(`/product/${product.id}#creneaux`);
            return;
        }
        addItem({ id: product.id, quantity: 1 }, ecomerce.cartItems, 'cart');
        notification.success({ message: 'Ajouté au panier', description: product.title, duration: 3 });
    }

    function ajouterAuxFavoris(e) {
        e.preventDefault();
        addItem({ id: product.id }, ecomerce.wishlistItems, 'wishlist');
        notification.success({ message: 'Ajouté à vos favoris', description: product.title, duration: 3 });
    }

    function ajouterAuComparateur(e) {
        e.preventDefault();
        addItem({ id: product.id }, ecomerce.compareItems, 'compare');
        notification.success({ message: 'Ajouté au comparateur', description: product.title, duration: 3 });
    }

    return (
        <ul className="ps-product__actions">
            <li>
                <a
                    href="#"
                    title={epuise ? 'Produit épuisé' : 'Ajouter au panier'}
                    aria-label={epuise ? 'Produit épuisé' : 'Ajouter au panier'}
                    aria-disabled={epuise}
                    className={epuise ? 'zy-desactive' : ''}
                    onClick={ajouterAuPanier}>
                    <i className="icon-bag2" />
                </a>
            </li>
            <li>
                <a href="#" title="Aperçu rapide" aria-label="Aperçu rapide" onClick={(e) => { e.preventDefault(); setIsQuickView(true); }}>
                    <i className="icon-eye" />
                </a>
            </li>
            <li>
                <a href="#" title="Ajouter aux favoris" aria-label="Ajouter aux favoris" onClick={ajouterAuxFavoris}>
                    <i className="icon-heart" />
                </a>
            </li>
            <li>
                <a href="#" title="Comparer" aria-label="Ajouter au comparateur" onClick={ajouterAuComparateur}>
                    <i className="icon-chart-bars" />
                </a>
            </li>
            <Modal
                centered
                footer={null}
                width={1024}
                onCancel={() => setIsQuickView(false)}
                open={isQuickView}
                destroyOnHidden
                closeIcon={<i className="icon icon-cross2" aria-label="Fermer" />}>
                <ProductDetailQuickView product={product} />
            </Modal>
        </ul>
    );
};

export default ProductActions;
