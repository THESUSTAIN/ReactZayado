'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import MesCommandes from '~/components/partials/account/MesCommandes';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mes commandes' }]} />
                <MesCommandes />
            </div>
        </PageContainer>
    );
}
