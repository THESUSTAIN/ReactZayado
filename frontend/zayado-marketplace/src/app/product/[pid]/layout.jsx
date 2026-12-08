import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';

/** Fiche produit : mise en page publiée du Page Builder (vitrine:produit) autour du module métier protégé. */
export default function Layout({ children }) {
    return (
        <AvecMiseEnPage cle="vitrine:produit" nomPage="Fiche produit">
            {children}
        </AvecMiseEnPage>
    );
}
