'use client';
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PaiementRetour from '~/components/partials/account/PaiementRetour';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Paiement' }]} />
                <Suspense fallback={null}>
                    <PaiementRetour />
                </Suspense>
            </div>
        </PageContainer>
    );
}
