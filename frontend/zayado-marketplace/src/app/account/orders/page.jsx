'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import MesCommandes from '~/components/partials/account/MesCommandes';
import PageContainer from '~/components/layouts/PageContainer';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';
import FooterDefault from '~/components/shared/footers/FooterDefault';

export default function Page() {
    // Mise en page publiée du Page Builder : le fil d'Ariane devient un widget ; le module métier reste protégé.
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                {avecBuilder ? null : <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mes commandes' }]} />}
                <ZoneBuilder nomModule="Suivi de commande">
                    <MesCommandes />
                </ZoneBuilder>
            </div>
        </PageContainer>
    );
}
