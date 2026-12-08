'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import StoreDetail from '~/components/partials/stores/StoreDetail';
import PageContainer from '~/components/layouts/PageContainer';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';

export default function StoreDetailPage() {
    // Mise en page publiée du Page Builder : le fil d'Ariane devient un widget ; le module métier reste protégé.
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;
    return (
        <PageContainer>
            {avecBuilder ? null : <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Boutiques', url: '/stores' }, { text: 'Boutique' }]} />}
            <ZoneBuilder nomModule="Boutique d’un vendeur">
                <StoreDetail />
            </ZoneBuilder>
        </PageContainer>
    );
}
