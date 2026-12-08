'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import CartContent from '~/components/ecomerce/CartContent';

export default function CartScreen() {
    // Mise en page publiée du Page Builder : le fil d'Ariane devient un widget ; le module métier reste protégé.
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                {avecBuilder ? null : <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mon panier' }]} />}
                <ZoneBuilder nomModule="Panier">
                    <div className="ps-section--shopping ps-shopping-cart">
                        <div className="container">
                            <div className="ps-section__header">
                                <h1>Mon panier</h1>
                            </div>
                            <CartContent />
                        </div>
                    </div>
                </ZoneBuilder>
            </div>
        </PageContainer>
    );
}
