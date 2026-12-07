'use client';
import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { FicheCatalogue } from '~/espace-pro/admin/cms/Catalogue';

export default function Page() {
    const { pid } = useParams();
    return (
        <Suspense fallback={null}>
            <FicheCatalogue key={pid} pid={pid} />
        </Suspense>
    );
}
