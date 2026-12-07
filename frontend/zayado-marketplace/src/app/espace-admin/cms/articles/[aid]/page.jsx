'use client';
import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { EditeurArticle } from '~/espace-pro/admin/cms/Articles';

export default function Page() {
    const { aid } = useParams();
    return (
        <Suspense fallback={null}>
            <EditeurArticle key={aid} aid={aid} />
        </Suspense>
    );
}
