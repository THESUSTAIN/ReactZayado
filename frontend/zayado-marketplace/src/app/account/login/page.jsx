'use client';
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import Login from '~/components/partials/account/Login';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--my-account">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Connexion' }]} />
                <Suspense fallback={null}>
                    <Login />
                </Suspense>
            </div>
        </PageContainer>
    );
}
