'use client';
import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { FichePortefeuille } from '~/espace-pro/admin/Portefeuilles';

export default function Page() {
    const { uid } = useParams();
    return (
        <Suspense fallback={null}>
            <FichePortefeuille uid={uid} />
        </Suspense>
    );
}
