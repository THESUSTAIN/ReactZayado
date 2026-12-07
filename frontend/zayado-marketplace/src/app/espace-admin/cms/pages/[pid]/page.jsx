'use client';
import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { EditeurPage } from '~/espace-pro/admin/cms/Pages';

export default function Page() {
    const { pid } = useParams();
    return (
        <Suspense fallback={null}>
            <EditeurPage key={pid} pid={pid} />
        </Suspense>
    );
}
