'use client';
import React from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { Empty, Skeleton, notification } from 'antd';
import useEcomerce from '~/hooks/useEcomerce';
import useListe from '~/zayado/useListe';
import { getStrapiImageURL } from '~/services/strapiServices/image/getStrapiImageService';
import { prix } from '~/zayado/format';

/** Comparateur : uniquement des caractéristiques réelles (prix, boutique, rayon, disponibilité). */
export default function Compare() {
    const cartItems = useSelector(({ ecomerce }) => ecomerce.cartItems);
    const { addItem, remplacer } = useEcomerce();
    const { items, chargement, erreur, produits } = useListe('compareItems');

    const ligne = (titre, rendu) => (
        <tr>
            <td className="heading">{titre}</td>
            {produits.map((p) => (
                <td key={p.id}>{rendu(p)}</td>
            ))}
        </tr>
    );

    let contenu;
    if (chargement) contenu = <Skeleton active paragraph={{ rows: 6 }} />;
    else if (erreur) contenu = <p role="alert">Le comparateur ne peut pas être affiché pour le moment.</p>;
    else if (!produits.length) contenu = <Empty description="Aucun produit à comparer pour le moment." />;
    else
        contenu = (
            <div className="table-responsive">
                <table className="table ps-table--compare">
                    <tbody>
                        {ligne('Produit', (p) => (
                            <div className="ps-product--compare">
                                <div className="ps-product__thumbnail">
                                    <Link href={`/product/${p.id}`}>
                                        <img src={getStrapiImageURL(p.thumbnail)} alt={p.title} loading="lazy" />
                                    </Link>
                                </div>
                                <div className="ps-product__content">
                                    <Link href={`/product/${p.id}`} className="ps-product__title">
                                        {p.title}
                                    </Link>
                                    <a href="#" className="zy-lien-retirer" onClick={(e) => { e.preventDefault(); remplacer(items.filter((i) => i.id !== p.id), 'compare'); }}>
                                        Retirer
                                    </a>
                                </div>
                            </div>
                        ))}
                        {ligne('Prix', (p) => <h4 className="price">{prix(p.price)}</h4>)}
                        {ligne('Boutique', (p) => (p.product_store ? <Link href={`/store/${p.product_store.slug}`}>{p.product_store.title}</Link> : '—'))}
                        {ligne('Rayon', (p) => (p.product_categories?.[0] ? <Link href={`/category/${p.product_categories[0].slug}`}>{p.product_categories[0].title}</Link> : '—'))}
                        {ligne('Disponibilité', (p) => (p.is_out_of_stock ? <span className="zy-stock zy-stock--epuise">Épuisé</span> : <span className="zy-stock">Disponible</span>))}
                        {ligne('', (p) =>
                            p.is_out_of_stock ? null : (
                                <a className="ps-btn" href="#" onClick={(e) => { e.preventDefault(); addItem({ id: p.id, quantity: 1 }, cartItems, 'cart'); notification.success({ message: 'Ajouté au panier', description: p.title, duration: 3 }); }}>
                                    Ajouter au panier
                                </a>
                            )
                        )}
                    </tbody>
                </table>
            </div>
        );

    return (
        <div className="ps-compare ps-section--shopping">
            <div className="container">
                <div className="ps-section__header">
                    <h1>Comparateur</h1>
                </div>
                <div className="ps-section__content">{contenu}</div>
            </div>
        </div>
    );
}
