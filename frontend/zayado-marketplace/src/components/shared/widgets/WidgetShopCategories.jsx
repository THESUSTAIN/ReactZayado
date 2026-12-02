'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import useProducCategory from '~/hooks/useProducCategory';

const WidgetShopCategories = ({ actif }) => {
    const { loading, categories, getCategories } = useProducCategory();
    useEffect(() => {
        getCategories();
    }, [getCategories]);
    return (
        <aside className="widget widget_shop">
            <h4 className="widget-title">Rayons</h4>
            {loading ? (
                <p>Chargement…</p>
            ) : (
                <ul className="ps-list--categories">
                    <li className={!actif ? 'current-menu-item' : ''}>
                        <Link href="/shop">Tous les produits</Link>
                    </li>
                    {categories.map((c) => (
                        <li key={c.slug} className={actif === c.slug ? 'current-menu-item' : ''}>
                            <Link href={`/category/${c.slug}`}>
                                {c.title} <span className="zy-compte">({c.count})</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </aside>
    );
};

export default WidgetShopCategories;
