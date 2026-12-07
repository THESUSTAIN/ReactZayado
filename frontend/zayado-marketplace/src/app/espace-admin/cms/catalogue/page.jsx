'use client';
import React, { Suspense } from 'react';
import { ListeCatalogue } from '~/espace-pro/admin/cms/Catalogue';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <ListeCatalogue />
        </Suspense>
    );
}
