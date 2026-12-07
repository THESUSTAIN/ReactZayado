'use client';
import React, { Suspense } from 'react';
import { ListeBoutiques } from '~/espace-pro/admin/Boutiques';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <ListeBoutiques />
        </Suspense>
    );
}
