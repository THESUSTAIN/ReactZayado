import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';

/** Page système « Commande et paiement » : mise en page publiée du Page Builder autour du module métier protégé. */
export default function Layout({ children }) {
    return (
        <AvecMiseEnPage cle="systeme:commande" nomPage="Commande et paiement">
            {children}
        </AvecMiseEnPage>
    );
}
