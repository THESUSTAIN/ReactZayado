import React from 'react';
import PageContainer from '~/components/layouts/PageContainer';
import DefaultHomeContent from '~/components/partials/homepage/home-default/DefaultHomeContent';
import getHeadData, { generatePageMetadata } from '~/utilities/seo/RoutePathsSEO';
import ZoneBuilder, { FournisseurMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';
import { lireMiseEnPage } from '~/page-builder/serveur';

export const metadata = generatePageMetadata(getHeadData('/marketplace'));

/**
 * Accueil de la Marketplace (2026-12-19) : l'ancien accueil de la vitrine, inchangé, désormais servi sur /marketplace.
 * Il garde sa clé du Page Builder « vitrine:accueil » : une mise en page déjà publiée pour lui le suit ici.
 */
export default async function Page() {
    const doc = await lireMiseEnPage({ cle: 'vitrine:accueil' });
    return (
        <FournisseurMiseEnPage cle="vitrine:accueil" doc={doc} nomPage="Accueil de la Marketplace">
            <PageContainer>
                <ZoneBuilder module={<DefaultHomeContent />} nomModule="Accueil de la Marketplace" />
            </PageContainer>
        </FournisseurMiseEnPage>
    );
}
