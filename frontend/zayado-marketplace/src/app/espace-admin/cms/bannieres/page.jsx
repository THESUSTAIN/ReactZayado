'use client';
import React, { Suspense } from 'react';
import Bannieres from '~/espace-pro/admin/cms/Bannieres';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <Bannieres />
        </Suspense>
    );
}
