import React from 'react';
import Link from 'next/link';
import { prix } from '~/zayado/format';

const ModuleDetailTopInformation = ({ product }) => {
    const { title, price, product_store, product_categories, is_out_of_stock, stock_level } = product;
    const rayon = product_categories?.[0];
    return (
        <header>
            <h1>{title}</h1>
            <div className="ps-product__meta">
                {product_store && (
                    <p>
                        Boutique :
                        <Link href={`/store/${product_store.slug}`} className="ml-2">
                            {product_store.title}
                        </Link>
                    </p>
                )}
                {rayon && (
                    <p>
                        Rayon :
                        <Link href={`/category/${rayon.slug}`} className="ml-2">
                            {rayon.title}
                        </Link>
                    </p>
                )}
            </div>
            <h4 className="ps-product__price">{prix(price)}</h4>
            <p className={`zy-stock ${is_out_of_stock ? 'zy-stock--epuise' : ''}`}>
                {is_out_of_stock
                    ? 'Épuisé'
                    : typeof stock_level === 'number'
                      ? `En stock (${stock_level} disponible${stock_level > 1 ? 's' : ''})`
                      : 'Disponible'}
            </p>
        </header>
    );
};

export default ModuleDetailTopInformation;
