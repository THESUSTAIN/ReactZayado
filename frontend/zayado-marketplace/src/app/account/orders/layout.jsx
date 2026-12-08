import React from 'react';
import AvecMiseEnPage from '~/page-builder/AvecMiseEnPage';

/** Page système « Suivi de commande » : mise en page publiée du Page Builder autour du module métier protégé. */
export default function Layout({ children }) {
    return (
        <AvecMiseEnPage cle="systeme:suivi-commande" nomPage="Suivi de commande">
            {children}
        </AvecMiseEnPage>
    );
}
