'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import Checkout from '~/components/partials/account/Checkout';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mon panier', url: '/account/shopping-cart' }, { text: 'Commande' }]} />
                <Checkout />
            </div>
        </PageContainer>
    );
}
