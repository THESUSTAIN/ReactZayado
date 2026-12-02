import React from 'react';
import Link from 'next/link';
import { Tabs } from 'antd';

/** Onglets réels : description saisie par le vendeur et présentation de sa boutique. */
const DefaultDescription = ({ product }) => {
    if (!product) return null;
    const items = [
        {
            key: 'description',
            label: 'Description',
            children: (
                <div className="ps-document zy-texte-vendeur">
                    {(product.description || '').split(/\n{2,}/).map((p, i) => (
                        <p key={i}>{p}</p>
                    ))}
                </div>
            ),
        },
    ];
    if (product.product_store) {
        items.push({
            key: 'boutique',
            label: 'La boutique',
            children: (
                <div className="ps-document">
                    <h4>{product.product_store.title}</h4>
                    <p>
                        <Link href={`/store/${product.product_store.slug}`}>Voir tous les produits de cette boutique</Link>
                    </p>
                </div>
            ),
        });
    }
    return (
        <div className="ps-product__content ps-tab-root">
            <Tabs defaultActiveKey="description" items={items} />
        </div>
    );
};

export default DefaultDescription;
