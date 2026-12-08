import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';

/** Page système « Boutique d’un vendeur » : mise en page publiée du Page Builder autour du module métier protégé. */
export default function Layout({ children }) {
    return (
        <AvecMiseEnPage cle="systeme:boutique-vendeur" nomPage="Boutique d’un vendeur">
            {children}
        </AvecMiseEnPage>
    );
}
