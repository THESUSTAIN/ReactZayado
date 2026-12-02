'use client';
import React from 'react';
import Link from 'next/link';
import { Alert, Spin } from 'antd';
import ModuleEcomerceCartItems from '~/components/ecomerce/modules/ModuleEcomerceCartItems';
import ModuleCartSummary from '~/components/ecomerce/modules/ModuleCartSummary';
import usePanier from '~/zayado/usePanier';

export default function CartContent() {
    const { chargement, erreur, vide, lignes, sousTotal, retires } = usePanier();

    if (chargement && !lignes.length) {
        return (
            <div className="text-center py-5">
                <Spin />
            </div>
        );
    }
    const avis = retires.length ? (
        <Alert
            type="warning"
            showIcon
            className="mb-4"
            message="Certains produits ne sont plus disponibles et ont été retirés de votre panier"
            description={retires.join(', ')}
        />
    ) : null;

    if (erreur) {
        return (
            <Alert type="error" showIcon message="Votre panier ne peut pas être affiché pour le moment. Réessayez dans un instant." />
        );
    }
    if (vide || !lignes.length) {
        return (
            <section>
                {avis}
                <div className="ps-section__content">
                    <div className="alert alert-info">
                        <p className="mb-0">Votre panier est vide.</p>
                    </div>
                    <div className="ps-section__cart-actions">
                        <Link href="/shop" className="ps-btn">
                            Découvrir les produits
                        </Link>
                    </div>
                </div>
            </section>
        );
    }
    return (
        <section>
            {avis}
            <div className="ps-section__content">
                <ModuleEcomerceCartItems products={lignes} />
                <div className="ps-section__cart-actions">
                    <Link href="/shop" className="ps-btn ps-btn--outline">
                        Continuer mes achats
                    </Link>
                </div>
            </div>
            <div className="ps-section__footer">
                <div className="row justify-content-end">
                    <div className="col-xl-4 col-lg-6 col-md-12 col-sm-12 col-12">
                        <ModuleCartSummary source={lignes} sousTotal={sousTotal} />
                        <Link href="/account/checkout" className="ps-btn ps-btn--fullwidth" data-testid="mp-passer-commande">
                            Passer commande
                        </Link>
                        <p className="zy-note mt-3">Vous indiquerez l'adresse de livraison puis paierez en ligne, en toute sécurité.</p>
                    </div>
                </div>
            </div>
        </section>
    );
}
