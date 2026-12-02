'use client';
import React from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import OnCartProduct from '~/components/elements/products/OnCartProduct';
import useEcomerce from '~/hooks/useEcomerce';
import usePanier from '~/zayado/usePanier';
import { prix } from '~/zayado/format';

const MiniCart = () => {
    const cartItems = useSelector(({ ecomerce }) => ecomerce.cartItems) || [];
    const { remplacer } = useEcomerce();
    const { lignes, sousTotal } = usePanier();

    function retirer(e, id) {
        e.preventDefault();
        remplacer(cartItems.filter((i) => i.id !== id), 'cart');
    }

    return (
        <div className="ps-cart--mini">
            <Link className="header__extra" href="/account/shopping-cart" aria-label={`Panier : ${cartItems.length} produit(s)`}>
                <i className="icon-bag2" />
                <span>
                    <i>{cartItems.length}</i>
                </span>
            </Link>
            <div className="ps-cart__content">
                {lignes.length === 0 ? (
                    <div className="ps-cart__items">
                        <span>Votre panier est vide</span>
                    </div>
                ) : (
                    <>
                        <div className="ps-cart__items">
                            {lignes.map((item) => (
                                <OnCartProduct product={item} key={item.id}>
                                    <a className="ps-product__remove" href="#" aria-label={`Retirer ${item.title}`} onClick={(e) => retirer(e, item.id)}>
                                        <i className="icon-cross" />
                                    </a>
                                </OnCartProduct>
                            ))}
                        </div>
                        <div className="ps-cart__footer">
                            <h3>
                                Sous-total :<strong>{prix(sousTotal)}</strong>
                            </h3>
                            <figure>
                                <Link href="/account/shopping-cart" className="ps-btn">
                                    Voir le panier
                                </Link>
                                <Link href="/account/checkout" className="ps-btn">
                                    Commander
                                </Link>
                            </figure>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default MiniCart;
