'use client';
/**
 * Module métier « Liste des produits » (/shop) : filtres et liste paginée du catalogue. Le Page Builder n'en règle
 * que la disposition (barre latérale à gauche / à droite / aucune, colonnes, produits par page, titre) — modèles
 * Martfury Shop Default, Shop Sidebar, Shop Without Banner. Réglages vides : rendu d'origine à l'identique.
 */
import React, { Suspense } from 'react';
import ShopItems from '~/components/partials/shop/ShopItems';
import WidgetShopCategories from '~/components/shared/widgets/WidgetShopCategories';
import WidgetShopFilterByPriceRange from '~/components/shared/widgets/WidgetShopFilterByPriceRange';

export default function ModuleBoutique({ reglages = {} }) {
    const barre = reglages.barre_laterale || 'gauche';
    const colonnes = Number(reglages.colonnes) || 4;
    const parPage = Number(reglages.par_page) || 12;
    const gauche = (
        <div className="ps-layout__left">
            <WidgetShopCategories />
            <Suspense fallback={null}>
                <WidgetShopFilterByPriceRange />
            </Suspense>
        </div>
    );
    return (
        <div className={`ps-layout--shop${barre === 'droite' ? ' zb-shop--droite' : ''}${barre === 'aucune' ? ' zb-shop--sans' : ''}`}>
            {barre === 'gauche' ? gauche : null}
            <div className="ps-layout__right">
                {reglages.afficher_titre === false ? null : <h1 className="ps-shop__heading zy-titre-page">Tous les produits</h1>}
                <Suspense fallback={null}>
                    <ShopItems columns={colonnes} pageSize={parPage} />
                </Suspense>
            </div>
            {barre === 'droite' ? gauche : null}
        </div>
    );
}
