'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import useProducCategory from '~/hooks/useProducCategory';
import { pluriel } from '~/zayado/format';

/** Rayons réellement présents (bloc « catégories » de Martfury, sans images factices). */
export default function RayonsAccueil() {
    const { categories, getCategories } = useProducCategory();
    useEffect(() => {
        getCategories();
    }, [getCategories]);
    if (!categories.length) return null;
    return (
        <div className="ps-top-categories">
            <div className="ps-container">
                <h3>Nos rayons</h3>
                <div className="row">
                    {categories.map((c) => (
                        <div className="col-xl-2 col-lg-3 col-md-4 col-sm-4 col-6" key={c.slug}>
                            <Link href={`/category/${c.slug}`} className="zy-rayon">
                                <span className="zy-rayon__initiale" aria-hidden="true">
                                    {c.title.charAt(0)}
                                </span>
                                <span className="zy-rayon__nom">{c.title}</span>
                                <span className="zy-rayon__nombre">{pluriel(c.count, 'produit', 'produits')}</span>
                            </Link>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
