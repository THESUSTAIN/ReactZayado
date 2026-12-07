'use client';
import React, { Suspense } from 'react';
import Attributs from '~/espace-pro/admin/cms/Attributs';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <Attributs />
        </Suspense>
    );
}
