'use client';
/** Blog de la vitrine : liste des articles publiés (module page-builder/modules/ModuleBlog), mise en page du Page Builder. */
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import ModuleBlog from '~/page-builder/modules/ModuleBlog';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';

export default function BlogPage() {
    // Avec une mise en page publiée (Page Builder), le fil d'Ariane devient un widget de la page.
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single">
                {avecBuilder ? null : <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Blog' }]} />}
                <ZoneBuilder
                    nomModule="Liste des articles"
                    module={(reglages) => (
                        <Suspense fallback={null}>
                            <ModuleBlog reglages={reglages} />
                        </Suspense>
                    )}
                />
            </div>
        </PageContainer>
    );
}
