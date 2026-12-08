'use client';
import React, { Suspense } from 'react';
import PageBuilderLayout from '~/page-builder/editeur/PageBuilderLayout';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <PageBuilderLayout />
        </Suspense>
    );
}
