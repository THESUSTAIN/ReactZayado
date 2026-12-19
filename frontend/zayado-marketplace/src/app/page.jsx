import React from 'react';
import PageContainer from '~/components/layouts/PageContainer';
import getHeadData, { generatePageMetadata } from '~/utilities/seo/RoutePathsSEO';
import ZoneBuilder, { FournisseurMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';
import { lireMiseEnPage } from '~/page-builder/serveur';
import { documentAccueilZayado } from '~/page-builder/templates/accueilZayado';

export const metadata = generatePageMetadata(getHeadData('/'));

/**
 * Accueil de la vitrine Zayado (2026-12-19) : l'écosystème avant ses services (IA, expertise, délégation, repos,
 * Marketplace, blog). Contenu = document du Page Builder « vitrine:zayado » : la version publiée si elle existe,
 * sinon le contenu par défaut (templates/accueilZayado.js), que le Page Builder ouvre pour le modifier.
 * La Marketplace a son propre accueil sur /marketplace.
 */
export default async function Page() {
    const publie = await lireMiseEnPage({ cle: 'vitrine:zayado' });
    const doc = publie?.sections?.length ? publie : documentAccueilZayado();
    return (
        <FournisseurMiseEnPage cle="vitrine:zayado" doc={doc} nomPage="Accueil Zayado">
            <PageContainer>
                <ZoneBuilder nomModule="Accueil Zayado" />
            </PageContainer>
        </FournisseurMiseEnPage>
    );
}
