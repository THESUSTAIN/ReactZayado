import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';

/** Page système « Panier » : mise en page publiée du Page Builder autour du module métier protégé. */
export default function Layout({ children }) {
    return (
        <AvecMiseEnPage cle="systeme:panier" nomPage="Panier">
            {children}
        </AvecMiseEnPage>
    );
}
