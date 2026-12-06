'use client';
import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { notification } from 'antd';
import useEcomerce from '~/hooks/useEcomerce';
import { ChoixCreneau, exigeCreneau } from '~/zayado/rendezvous';

/** Quantité (bornée au stock connu), ajout au panier, favoris, comparateur. */
const ModuleDetailShoppingActions = ({ product, extended = false }) => {
    const ecomerce = useSelector(({ ecomerce }) => ecomerce);
    const [quantity, setQuantity] = useState(1);
    const { addItem } = useEcomerce();
    const epuise = Boolean(product.is_out_of_stock);
    const maximum = typeof product.stock_level === 'number' ? product.stock_level : 99;

    function ajouterAuPanier(e) {
        e.preventDefault();
        if (epuise) return;
        addItem({ id: product.id, quantity }, ecomerce.cartItems, 'cart');
        notification.success({ message: 'Ajouté au panier', description: `${quantity} × ${product.title}`, duration: 3 });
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

    // Service sur rendez-vous : le client choisit d'abord son créneau (il est ensuite ajouté au panier).
    if (exigeCreneau(product)) {
        return (
            <div className={`ps-product__shopping zy-shopping-rdv${extended ? ' extend' : ''}`}>
                <ChoixCreneau product={product} />
            </div>
        );
    }

    return (
        <div className={`ps-product__shopping${extended ? ' extend' : ''}`}>
            <figure>
                <figcaption>Quantité</figcaption>
                <div className="form-group--number">
                    <button
                        type="button"
                        className="up"
                        aria-label="Augmenter la quantité"
                        disabled={epuise || quantity >= maximum}
                        onClick={() => setQuantity((q) => Math.min(maximum, q + 1))}>
                        <i className="fa fa-plus" />
                    </button>
                    <button
                        type="button"
                        className="down"
                        aria-label="Diminuer la quantité"
                        disabled={quantity <= 1}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
                        <i className="fa fa-minus" />
                    </button>
                    <input className="form-control" type="text" value={quantity} readOnly aria-label="Quantité" />
                </div>
            </figure>
            <a className={`ps-btn ${epuise ? 'zy-desactive' : ''}`} href="#" aria-disabled={epuise} onClick={ajouterAuPanier}>
                {epuise ? 'Épuisé' : 'Ajouter au panier'}
            </a>
            <div className="ps-product__actions">
                <a href="#" title="Ajouter aux favoris" aria-label="Ajouter aux favoris" onClick={ajouterAuxFavoris}>
                    <i className="icon-heart" />
                </a>
                <a href="#" title="Comparer" aria-label="Ajouter au comparateur" onClick={ajouterAuComparateur}>
                    <i className="icon-chart-bars" />
                </a>
            </div>
        </div>
    );
};

export default ModuleDetailShoppingActions;
