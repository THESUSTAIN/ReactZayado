'use client';
import React, { Suspense } from 'react';
import JournalAdmin from '~/espace-pro/admin/JournalAdmin';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <JournalAdmin />
        </Suspense>
    );
}
