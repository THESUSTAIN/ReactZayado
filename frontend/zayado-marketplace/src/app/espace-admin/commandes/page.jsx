'use client';
import React, { Suspense } from 'react';
import { ListeCommandes } from '~/espace-pro/admin/Commandes';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <ListeCommandes />
        </Suspense>
    );
}
