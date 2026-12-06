'use client';
import React, { Suspense } from 'react';
import GardeEspace from '~/zayado/GardeEspace';
import EspaceAdmin from '~/espace-pro/admin/EspaceAdmin';

/** Espace administrateur de la Marketplace : ADMIN Marketplace uniquement (contrôlé aussi par chaque API). */
export default function Page() {
    return (
        <GardeEspace espace="admin">
            <Suspense fallback={null}>
                <EspaceAdmin />
            </Suspense>
        </GardeEspace>
    );
}
