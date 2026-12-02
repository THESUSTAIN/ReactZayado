'use client';
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import Register from '~/components/partials/account/Register';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--my-account">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Créer un compte' }]} />
                <Suspense fallback={null}>
                    <Register />
                </Suspense>
            </div>
        </PageContainer>
    );
}
