'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import StoreDetail from '~/components/partials/stores/StoreDetail';
import PageContainer from '~/components/layouts/PageContainer';

export default function StoreDetailPage() {
    return (
        <PageContainer>
            <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Boutiques', url: '/stores' }, { text: 'Boutique' }]} />
            <StoreDetail />
        </PageContainer>
    );
}
