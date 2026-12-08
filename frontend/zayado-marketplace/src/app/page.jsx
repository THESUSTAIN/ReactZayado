import React from 'react';
import PageContainer from '~/components/layouts/PageContainer';
import DefaultHomeContent from '~/components/partials/homepage/home-default/DefaultHomeContent';
import getHeadData, {
    generatePageMetadata,
} from '~/utilities/seo/RoutePathsSEO';
import ZoneBuilder, { FournisseurMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';
import { lireMiseEnPage } from '~/page-builder/serveur';

export const metadata = generatePageMetadata(getHeadData('/'));

export default async function Page() {
    // Mise en page PUBLIÉE dans le Page Builder (vitrine:accueil) ; sans elle, l'accueil d'origine.
    const doc = await lireMiseEnPage({ cle: 'vitrine:accueil' });
    return (
        <FournisseurMiseEnPage cle="vitrine:accueil" doc={doc} nomPage="Accueil">
            <PageContainer>
                <ZoneBuilder module={<DefaultHomeContent />} nomModule="Accueil d’origine" />
            </PageContainer>
        </FournisseurMiseEnPage>
    );
}
