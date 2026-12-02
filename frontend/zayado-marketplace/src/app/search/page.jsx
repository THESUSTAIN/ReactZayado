'use client';
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import SearchContent from '~/components/partials/search/SearchContent';
import SkeletonProduct from '~/components/elements/skeletons/SkeletonProduct';

export default function SearchPage() {
    return (
        <PageContainer>
            <div className="ps-page">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Recherche' }]} />
            </div>
            <Suspense fallback={<SkeletonProduct />}>
                <SearchContent />
            </Suspense>
        </PageContainer>
    );
}
