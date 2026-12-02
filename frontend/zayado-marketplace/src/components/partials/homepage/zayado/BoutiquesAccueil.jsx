'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import useStores from '~/hooks/useStores';
import { pluriel } from '~/zayado/format';

export default function BoutiquesAccueil() {
    const { stores, getStores } = useStores();
    useEffect(() => {
        getStores();
    }, [getStores]);
    if (!stores.length) return null;
    return (
        <div className="ps-product-list zy-boutiques">
            <div className="ps-container">
                <div className="ps-section__header">
                    <h3>Les boutiques</h3>
                    <ul className="ps-section__links">
                        <li>
                            <Link href="/stores">Toutes les boutiques</Link>
                        </li>
                    </ul>
                </div>
                <div className="row">
                    {stores.slice(0, 6).map((b) => (
                        <div className="col-xl-2 col-lg-3 col-md-4 col-sm-6 col-12" key={b.slug}>
                            <Link href={`/store/${b.slug}`} className="zy-boutique">
                                <span className="zy-boutique__initiale" aria-hidden="true">
                                    {b.title.charAt(0)}
                                </span>
                                <strong>{b.title}</strong>
                                <span>{pluriel(b.products_count, 'produit', 'produits')}</span>
                            </Link>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
