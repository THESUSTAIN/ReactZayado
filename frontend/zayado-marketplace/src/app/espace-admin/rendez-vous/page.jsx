'use client';
import React, { Suspense } from 'react';
import RendezVous from '~/espace-pro/admin/RendezVous';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <RendezVous />
        </Suspense>
    );
}
