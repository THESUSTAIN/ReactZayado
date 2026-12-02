'use client';
import React from 'react';
import { useSearchParams } from 'next/navigation';
import ShopItems from '~/components/partials/shop/ShopItems';

/** Résultats de recherche : mêmes cartes, tri et pagination que le catalogue. */
export default function SearchContent() {
    const mot = (useSearchParams().get('keyword') || '').trim();
    return (
        <div className="ps-shop ps-shop--search">
            <div className="container">
                <div className="ps-shop__header">
                    <h1>{mot ? <>Résultats pour « <strong>{mot}</strong> »</> : 'Recherche'}</h1>
                </div>
                <div className="ps-shop__content">
                    {mot ? <ShopItems columns={4} pageSize={12} q={mot} /> : <p>Saisissez un mot dans la barre de recherche.</p>}
                </div>
            </div>
        </div>
    );
}
