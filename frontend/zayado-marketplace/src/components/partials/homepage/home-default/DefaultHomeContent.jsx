'use client';
import React from 'react';
import HeroZayado from '~/components/partials/homepage/zayado/HeroZayado';
import CatalogueVide from '~/components/partials/homepage/zayado/CatalogueVide';
import RayonsAccueil from '~/components/partials/homepage/zayado/RayonsAccueil';
import SelectionProduits from '~/components/partials/homepage/zayado/SelectionProduits';
import RayonsEnVedette from '~/components/partials/homepage/zayado/RayonsEnVedette';
import BoutiquesAccueil from '~/components/partials/homepage/zayado/BoutiquesAccueil';
import Newletters from '~/components/partials/commons/Newletters';

export default function DefaultHomeContent() {
    return (
        <main id="homepage-1">
            <HeroZayado />
            <CatalogueVide />
            <RayonsAccueil />
            <SelectionProduits titre="Nouveautés" tri="recent" />
            <RayonsEnVedette />
            <BoutiquesAccueil />
            <SelectionProduits titre="Petits prix" tri="prix_asc" lienTout="/shop?tri=prix_asc" />
            <Newletters />
        </main>
    );
}
