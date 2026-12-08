'use client';
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import Newsletters from '~/components/partials/commons/Newletters';
import SearchContent from '~/components/partials/search/SearchContent';
import SkeletonProduct from '~/components/elements/skeletons/SkeletonProduct';

const SearchPage = () => {
    const breadcrumb = [
        {
            text: 'Home',
            url: '/',
        },
        {
            text: 'Search Result',
        },
    ];

    return (
        <PageContainer title={`Search results`}>
            <div className="ps-page">
                <BreadCrumb breacrumb={breadcrumb} />
            </div>
            <div className="container">
                <Suspense fallback={<SkeletonProduct />}>
                    <SearchContent />
                </Suspense>
            </div>
            <Newsletters layout="container" />
        </PageContainer>
    );
};

export default SearchPage;
