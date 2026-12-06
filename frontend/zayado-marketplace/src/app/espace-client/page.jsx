'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import GardeEspace from '~/zayado/GardeEspace';
import TableauClient from '~/components/partials/account/TableauClient';

/** Espace client : tableau de bord qui rassemble les pages « Mon compte » existantes (profil CLIENT actif). */
export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--my-account">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Espace client' }]} />
                <GardeEspace espace="client">
                    <TableauClient />
                </GardeEspace>
            </div>
        </PageContainer>
    );
}
