'use client';
import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { FicheBoutique } from '~/espace-pro/admin/Boutiques';

export default function Page() {
    const { bid } = useParams();
    return (
        <Suspense fallback={null}>
            <FicheBoutique bid={bid} />
        </Suspense>
    );
}
