'use client';
import React, { Suspense } from 'react';
import GardeEspace from '~/zayado/GardeEspace';
import EspaceVendeur from '~/espace-pro/vendeur/EspaceVendeur';

/** Espace vendeur (déplacé de Zayado App) : profil VENDEUR actif ou administrateur central, revérifiés par l'API. */
export default function Page() {
    return (
        <GardeEspace espace="vendeur">
            <Suspense fallback={null}>
                <EspaceVendeur />
            </Suspense>
        </GardeEspace>
    );
}
