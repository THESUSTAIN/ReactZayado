import React from 'react';
import Link from 'next/link';
import { pluriel } from '~/zayado/format';

const StoreDefault = ({ source }) => (
    <article className="ps-block--store-2">
        <div className="ps-block__content bg--cover zy-boutique-banniere">
            <figure>
                <h4>
                    <Link href={`/store/${source.slug}`}>{source.title}</Link>
                </h4>
                {source.description && <p className="zy-coupe-3">{source.description}</p>}
                <p>{pluriel(source.products_count || 0, 'produit en ligne', 'produits en ligne')}</p>
            </figure>
        </div>
        <div className="ps-block__author">
            <span className="ps-block__user zy-avatar" aria-hidden="true">
                {source.title.charAt(0).toUpperCase()}
            </span>
            <Link href={`/store/${source.slug}`} className="ps-btn">
                Voir la boutique
            </Link>
        </div>
    </article>
);

export default StoreDefault;
