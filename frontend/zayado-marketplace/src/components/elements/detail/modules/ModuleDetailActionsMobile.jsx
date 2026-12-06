'use client';
import React from 'react';
import { useSelector } from 'react-redux';
import { useRouter } from 'next/navigation';
import useEcomerce from '~/hooks/useEcomerce';
import { exigeCreneau } from '~/zayado/rendezvous';

const ModuleDetailActionsMobile = ({ product }) => {
    const { addItem } = useEcomerce();
    const router = useRouter();
    const ecomerce = useSelector(({ ecomerce }) => ecomerce);
    if (!product) return null;
    const epuise = Boolean(product.is_out_of_stock);
    return (
        <div className="ps-product__actions-mobile">
            <a
                className={`ps-btn ${epuise ? 'zy-desactive' : ''}`}
                href="#"
                aria-disabled={epuise}
                onClick={(e) => {
                    e.preventDefault();
                    if (epuise) return;
                    if (exigeCreneau(product)) {
                        document.getElementById('creneaux')?.scrollIntoView({ behavior: 'smooth' });
                        return;
                    }
                    addItem({ id: product.id, quantity: 1 }, ecomerce.cartItems, 'cart');
                    router.push('/account/shopping-cart');
                }}>
                {epuise ? 'Épuisé' : 'Ajouter au panier'}
            </a>
        </div>
    );
};

export default ModuleDetailActionsMobile;
