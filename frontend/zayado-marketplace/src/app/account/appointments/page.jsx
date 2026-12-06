'use client';
import React, { Suspense } from 'react';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import { MesRendezVous } from '~/zayado/rendezvous';

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mes rendez-vous' }]} />
                <Suspense fallback={null}>
                    <MesRendezVous />
                </Suspense>
            </div>
        </PageContainer>
    );
}
