'use client';
import React, { Suspense } from 'react';
import { ListeArticles } from '~/espace-pro/admin/cms/Articles';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <ListeArticles />
        </Suspense>
    );
}
