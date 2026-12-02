'use client';
import React from 'react';
import { useSelector } from 'react-redux';
import Link from 'next/link';
import { Empty, Skeleton, notification } from 'antd';
import useEcomerce from '~/hooks/useEcomerce';
import CartProduct from '~/components/elements/products/CartProduct';
import useListe from '~/zayado/useListe';
import { prix } from '~/zayado/format';

export default function Wishlist() {
    const cartItems = useSelector(({ ecomerce }) => ecomerce.cartItems);
    const { addItem, remplacer } = useEcomerce();
    const { items, chargement, erreur, produits } = useListe('wishlistItems');

    let contenu;
    if (chargement) contenu = <Skeleton active paragraph={{ rows: 4 }} />;
    else if (erreur) contenu = <p role="alert">Vos favoris ne peuvent pas être affichés pour le moment.</p>;
    else if (!produits.length) contenu = <Empty description="Vous n'avez pas encore de favoris." />;
    else
        contenu = (
            <div className="table-responsive">
                <table className="table ps-table--whishlist">
                    <thead>
                        <tr>
                            <th>
                                <span className="sr-only">Retirer</span>
                            </th>
                            <th>Produit</th>
                            <th>Prix</th>
                            <th>Boutique</th>
                            <th>
                                <span className="sr-only">Panier</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {produits.map((p) => (
                            <tr key={p.id}>
                                <td>
                                    <a href="#" aria-label={`Retirer ${p.title} des favoris`} onClick={(e) => { e.preventDefault(); remplacer(items.filter((i) => i.id !== p.id), 'wishlist'); }}>
                                        <i className="icon-cross" />
                                    </a>
                                </td>
                                <td>
                                    <CartProduct product={p} />
                                </td>
                                <td className="price">{prix(p.price)}</td>
                                <td>{p.product_store && <Link href={`/store/${p.product_store.slug}`}>{p.product_store.title}</Link>}</td>
                                <td>
                                    {p.is_out_of_stock ? (
                                        <span className="zy-stock zy-stock--epuise">Épuisé</span>
                                    ) : (
                                        <a className="ps-btn" href="#" onClick={(e) => { e.preventDefault(); addItem({ id: p.id, quantity: 1 }, cartItems, 'cart'); notification.success({ message: 'Ajouté au panier', description: p.title, duration: 3 }); }}>
                                            Ajouter au panier
                                        </a>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );

    return (
        <div className="ps-section--shopping ps-whishlist">
            <div className="container">
                <div className="ps-section__header">
                    <h1>Mes favoris</h1>
                </div>
                <div className="ps-section__content">{contenu}</div>
                <p className="zy-note">Vos favoris sont enregistrés sur cet appareil.</p>
            </div>
        </div>
    );
}
