'use client';
import React from 'react';
import Link from 'next/link';
import PageContainer from '~/components/layouts/PageContainer';

export default function NotFound() {
    return (
        <PageContainer>
            <div className="ps-page--404">
                <div className="container">
                    <div className="ps-section__content">
                        <figure>
                            <h1 className="zy-404">404</h1>
                            <h3>Cette page n'existe pas</h3>
                            <p>
                                Elle a peut-être été déplacée ou supprimée.{' '}
                                <Link href="/">Retour à l'accueil</Link>
                            </p>
                        </figure>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
