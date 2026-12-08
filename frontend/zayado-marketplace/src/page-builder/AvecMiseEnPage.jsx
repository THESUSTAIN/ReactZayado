/**
 * Layout serveur d'une route de la vitrine construite dans le Page Builder : lit la mise en page PUBLIÉE (cache
 * étiqueté, invalidé à la publication) et la fournit à <ZoneBuilder> placé dans la page. Aucune mise en page :
 * la page s'affiche exactement comme avant.
 */
import React from 'react';
import { FournisseurMiseEnPage } from './rendu/ZoneBuilder';
import { lireMiseEnPage } from './serveur';

export default async function AvecMiseEnPage({ cle, nomPage = '', children }) {
    const doc = await lireMiseEnPage({ cle });
    return (
        <FournisseurMiseEnPage cle={cle} doc={doc} nomPage={nomPage}>
            {children}
        </FournisseurMiseEnPage>
    );
}
