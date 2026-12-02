'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import VendreSurZayado from '~/components/partials/vendor/VendreSurZayado';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import PageContainer from '~/components/layouts/PageContainer';

export default function BecomeAVendorPage() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Vendre sur Zayado' }]} />
                <VendreSurZayado />
            </div>
        </PageContainer>
    );
}
