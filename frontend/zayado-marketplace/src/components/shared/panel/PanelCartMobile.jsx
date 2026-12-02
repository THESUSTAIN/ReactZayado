'use client';
import React from 'react';
import Link from 'next/link';
import MobileCartProduct from '~/components/elements/products/MobileCartProduct';
import usePanier from '~/zayado/usePanier';
import { prix } from '~/zayado/format';

const PanelCartMobile = () => {
    const { lignes, sousTotal } = usePanier();
    return (
        <div className="ps-cart--mobile">
            <div className="ps-cart__content">
                {lignes.length > 0 ? (
                    lignes.map((p) => <MobileCartProduct product={p} key={p.id} />)
                ) : (
                    <div className="ps-cart__items">
                        <span>Votre panier est vide.</span>
                        <div className="ps-cart__footer">
                            <Link href="/shop" className="ps-btn">
                                Découvrir les produits
                            </Link>
                        </div>
                    </div>
                )}
            </div>
            {lignes.length > 0 && (
                <div className="ps-cart__footer">
                    <h3>
                        Sous-total :<strong>{prix(sousTotal)}</strong>
                    </h3>
                    <figure>
                        <Link href="/account/shopping-cart" className="ps-btn">
                            Voir le panier
                        </Link>
                    </figure>
                </div>
            )}
        </div>
    );
};

export default PanelCartMobile;
