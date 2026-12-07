'use client';
import React, { Suspense } from 'react';
import { ListePortefeuilles } from '~/espace-pro/admin/Portefeuilles';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <ListePortefeuilles />
        </Suspense>
    );
}
