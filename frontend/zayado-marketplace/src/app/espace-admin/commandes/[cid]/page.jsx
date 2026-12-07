'use client';
import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { FicheCommande } from '~/espace-pro/admin/Commandes';

export default function Page() {
    const { cid } = useParams();
    return (
        <Suspense fallback={null}>
            <FicheCommande cid={cid} />
        </Suspense>
    );
}
