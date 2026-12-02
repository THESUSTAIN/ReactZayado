'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import CartContent from '~/components/ecomerce/CartContent';

export default function CartScreen() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mon panier' }]} />
                <div className="ps-section--shopping ps-shopping-cart">
                    <div className="container">
                        <div className="ps-section__header">
                            <h1>Mon panier</h1>
                        </div>
                        <CartContent />
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
