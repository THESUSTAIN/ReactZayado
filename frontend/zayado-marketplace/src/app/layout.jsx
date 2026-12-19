import React from 'react';

import '~/public/static/fonts/Linearicons/Font/demo-files/demo.css';
import '~/public/static/fonts/font-awesome/css/font-awesome.min.css';
import '~/public/static/css/bootstrap.min.css';
import '~/public/static/css/slick.min.css';
import '~/scss/style.scss';
import '~/scss/home-default.scss';
import '~/scss/zayado.scss';
import '~/scss/zayado-vitrine.scss';
import '~/page-builder/rendu.scss';
import getHeadData, {
    generatePageMetadata,
} from '~/utilities/seo/RoutePathsSEO';
import { FournisseurSite } from '~/page-builder/rendu/Site';
import { lireReglagesSite } from '~/page-builder/serveur';
import GardeMaintenance from '~/zayado/GardeMaintenance';

export const metadata = generatePageMetadata(getHeadData('/'));
export default async function RootLayout({ children }) {
    // Paramètres du site PUBLIÉS dans le Page Builder (logo, en-tête, pied de page) ; null → rendu d'origine.
    const site = await lireReglagesSite();
    return (
        <html lang="fr">
            <body>
                <FournisseurSite reglages={site}>
                    <GardeMaintenance>{children}</GardeMaintenance>
                </FournisseurSite>
            </body>
        </html>
    );
}
