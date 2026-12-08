import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';
import getHeadData, { generatePageMetadata } from '~/utilities/seo/RoutePathsSEO';

export const metadata = generatePageMetadata(getHeadData('/blog'));

export default function Layout({ children }) {
    return (
        <AvecMiseEnPage cle="vitrine:blog" nomPage="Blog">
            {children}
        </AvecMiseEnPage>
    );
}
