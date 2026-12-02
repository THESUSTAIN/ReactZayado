import React, { useEffect } from 'react';
import Link from 'next/link';
import useProducCategory from '~/hooks/useProducCategory';

const PanelCategories = () => {
    const { categories, getCategories, loading } = useProducCategory();
    useEffect(() => {
        getCategories();
    }, [getCategories]);
    return (
        <ul className="menu--mobile-2 zy-menu-mobile">
            <li>
                <Link href="/shop">Tous les produits</Link>
            </li>
            {loading && <li>Chargement…</li>}
            {categories.map((c) => (
                <li key={c.slug}>
                    <Link href={`/category/${c.slug}`}>
                        {c.title} <span className="zy-compte">({c.count})</span>
                    </Link>
                </li>
            ))}
        </ul>
    );
};

export default PanelCategories;
