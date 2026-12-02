'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import UserInformation from '~/components/partials/account/UserInformation';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import PageContainer from '~/components/layouts/PageContainer';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--my-account">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mon compte' }]} />
                <UserInformation />
            </div>
        </PageContainer>
    );
}
