'use client';
import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import FicheUtilisateur from '~/espace-pro/admin/FicheUtilisateur';

export default function Page() {
    const { uid } = useParams();
    return (
        <Suspense fallback={null}>
            <FicheUtilisateur uid={uid} />
        </Suspense>
    );
}
