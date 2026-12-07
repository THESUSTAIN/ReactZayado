'use client';
import React, { Suspense } from 'react';
import TableauDeBord from '~/espace-pro/admin/TableauDeBord';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <TableauDeBord />
        </Suspense>
    );
}
