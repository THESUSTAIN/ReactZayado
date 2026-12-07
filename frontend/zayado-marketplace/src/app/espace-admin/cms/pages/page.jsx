'use client';
import React, { Suspense } from 'react';
import { ListePages } from '~/espace-pro/admin/cms/Pages';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <ListePages />
        </Suspense>
    );
}
