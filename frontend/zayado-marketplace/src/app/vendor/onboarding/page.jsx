'use client';
import React from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import OnboardingVendeur from '~/components/partials/vendor/OnboardingVendeur';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import PageContainer from '~/components/layouts/PageContainer';

export default function OnboardingVendeurPage() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single">
                <BreadCrumb
                    breacrumb={[
                        { text: 'Accueil', url: '/' },
                        { text: 'Vendre sur Zayado', url: '/vendor/become-a-vendor' },
                        { text: 'Ma boutique' },
                    ]}
                />
                <OnboardingVendeur />
            </div>
        </PageContainer>
    );
}
