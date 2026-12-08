'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import ModuleBoutique from '~/page-builder/modules/ModuleBoutique';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';

export default function Page() {
    // Avec une mise en page publiée (Page Builder), le fil d'Ariane devient un widget de la page.
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;
    return (
        <PageContainer>
            <div className="ps-page--shop">
                {avecBuilder ? null : <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Tous les produits' }]} layout="fullwidth" />}
                <ZoneBuilder
                    nomModule="Liste des produits"
                    module={(reglages) => (
                        <div className="ps-container">
                            <ModuleBoutique reglages={reglages} />
                        </div>
                    )}
                />
            </div>
        </PageContainer>
    );
}
