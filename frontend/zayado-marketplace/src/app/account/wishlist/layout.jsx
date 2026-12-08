import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';

/** Page système « Favoris » : mise en page publiée du Page Builder autour du module métier protégé. */
export default function Layout({ children }) {
    return (
        <AvecMiseEnPage cle="systeme:favoris" nomPage="Favoris">
            {children}
        </AvecMiseEnPage>
    );
}
