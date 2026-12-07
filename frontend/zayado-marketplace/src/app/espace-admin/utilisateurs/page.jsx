'use client';
import React, { Suspense } from 'react';
import Utilisateurs from '~/espace-pro/admin/Utilisateurs';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <Utilisateurs />
        </Suspense>
    );
}
