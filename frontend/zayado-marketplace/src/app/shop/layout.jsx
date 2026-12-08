import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';
import getHeadData, {
    generatePageMetadata,
} from '~/utilities/seo/RoutePathsSEO';

export const metadata = generatePageMetadata(getHeadData('/shop'));

export default function ShopLayout({ children }) {
    return (
        <AvecMiseEnPage cle="vitrine:boutique" nomPage="Liste des produits">
            {children}
        </AvecMiseEnPage>
    );
}
