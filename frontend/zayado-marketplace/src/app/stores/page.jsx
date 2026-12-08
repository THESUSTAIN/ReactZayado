'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import ModuleBoutiques from '~/page-builder/modules/ModuleBoutiques';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';

export default function StoreListPage() {
    // Avec une mise en page publiée (Page Builder), le fil d'Ariane devient un widget de la page.
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single ps-page--vendor">
                {avecBuilder ? null : <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Boutiques' }]} />}
                <ZoneBuilder nomModule="Liste des boutiques" module={(reglages) => <ModuleBoutiques reglages={reglages} />} />
            </div>
        </PageContainer>
    );
}
