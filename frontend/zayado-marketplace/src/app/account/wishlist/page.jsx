'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import Wishlist from '~/components/partials/account/Wishlist';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import PageContainer from '~/components/layouts/PageContainer';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mes favoris' }]} />
                <Wishlist />
            </div>
        </PageContainer>
    );
}
