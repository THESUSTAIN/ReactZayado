'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import useProducCategory from '~/hooks/useProducCategory';

/** Rayons réellement présents dans le catalogue (aucun lien vers une page vide). */
const FooterLinks = () => {
    const { categories, getCategories } = useProducCategory();
    useEffect(() => {
        getCategories();
    }, [getCategories]);
    if (!categories.length) return null;
    return (
        <div className="ps-footer__links">
            <p>
                <strong>Rayons :</strong>
                {categories.map((c) => (
                    <Link key={c.slug} href={`/category/${c.slug}`}>
                        {c.title}
                    </Link>
                ))}
            </p>
        </div>
    );
};

export default FooterLinks;
