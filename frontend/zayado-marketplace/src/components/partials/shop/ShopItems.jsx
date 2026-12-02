'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Pagination, Empty } from 'antd';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Product from '~/components/elements/products/Product';
import WideProduct from '~/components/elements/products/WideProduct';
import ModuleShopSortBy, { TRIS } from '~/components/partials/shop/modules/ModuleShopSortBy';
import SkeletonProduct from '~/components/elements/skeletons/SkeletonProduct';
import { generateTempArray } from '~/utilities/common-helpers';
import useGetProducts from '~/hooks/useGetProducts';
import { pluriel } from '~/zayado/format';

const COLONNES = {
    2: 'col-xl-6 col-lg-6 col-md-6 col-sm-6 col-6',
    3: 'col-xl-4 col-lg-4 col-md-4 col-sm-6 col-6',
    4: 'col-xl-3 col-lg-4 col-md-6 col-sm-6 col-6',
    6: 'col-xl-2 col-lg-4 col-md-6 col-sm-6 col-6',
};

const nombre = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

/**
 * Liste de produits pilotée par l'adresse (page, tri, prix_min, prix_max) : partageable,
 * compatible avec le bouton « Précédent ». `categorie`, `boutique` et `q` fixent le périmètre.
 */
const ShopItems = ({ columns = 4, pageSize = 12, categorie, boutique, q }) => {
    const router = useRouter();
    const chemin = usePathname();
    const params = useSearchParams();
    const [grille, setGrille] = useState(true);
    const { loading, error, products, meta, getStrapiProducts } = useGetProducts();

    const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
    const tri = TRIS.some((t) => t.valeur === params.get('tri')) ? params.get('tri') : 'recent';
    const prixMin = nombre(params.get('prix_min'));
    const prixMax = nombre(params.get('prix_max'));

    useEffect(() => {
        const filters = {};
        if (categorie) filters.product_categories = { slug: { $eq: categorie } };
        if (boutique) filters.product_store = { slug: { $eq: boutique } };
        if (q) filters.title = { $contains: q };
        if (prixMin !== undefined || prixMax !== undefined) filters.price = { $gte: prixMin, $lte: prixMax };
        getStrapiProducts({ tri, filters, pagination: { page, pageSize } });
    }, [categorie, boutique, q, tri, page, prixMin, prixMax, pageSize, getStrapiProducts]);

    function aller(modifs) {
        const p = new URLSearchParams(params.toString());
        Object.entries(modifs).forEach(([k, v]) => (v === undefined || v === null || v === '' ? p.delete(k) : p.set(k, v)));
        router.push(`${chemin}${p.toString() ? `?${p}` : ''}`, { scroll: false });
    }

    const total = meta?.pagination?.total ?? 0;
    const classe = COLONNES[columns] || COLONNES[4];

    const contenu = useMemo(() => {
        if (loading) {
            return (
                <div className="row">
                    {generateTempArray(pageSize).map((i) => (
                        <div className={classe} key={i}>
                            <SkeletonProduct />
                        </div>
                    ))}
                </div>
            );
        }
        if (error) {
            return (
                <p className="ps-shop__error" role="alert">
                    Les produits ne peuvent pas être chargés pour le moment. Réessayez dans un instant.
                </p>
            );
        }
        if (!products.length) return <Empty description="Aucun produit ne correspond à votre recherche." />;
        if (grille) {
            return (
                <div className="ps-shop-items">
                    <div className="row">
                        {products.map((item) => (
                            <div className={classe} key={item.id}>
                                <Product product={item} />
                            </div>
                        ))}
                    </div>
                </div>
            );
        }
        return products.map((item) => <WideProduct product={item} key={item.id} />);
    }, [loading, error, products, grille, classe, pageSize]);

    return (
        <div className="ps-shopping">
            <div className="ps-shopping__header">
                <p role="status">
                    <strong className="mr-2">{loading ? '…' : pluriel(total, 'produit', 'produits')}</strong>
                </p>
                <div className="ps-shopping__actions">
                    <ModuleShopSortBy valeur={tri} onChange={(v) => aller({ tri: v === 'recent' ? undefined : v, page: undefined })} />
                    <div className="ps-shopping__view">
                        <p>Affichage</p>
                        <ul className="ps-tab-list">
                            <li className={grille ? 'active' : ''}>
                                <a href="#" aria-label="Affichage en grille" onClick={(e) => { e.preventDefault(); setGrille(true); }}>
                                    <i className="icon-grid" />
                                </a>
                            </li>
                            <li className={!grille ? 'active' : ''}>
                                <a href="#" aria-label="Affichage en liste" onClick={(e) => { e.preventDefault(); setGrille(false); }}>
                                    <i className="icon-list4" />
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
            <div className="ps-shopping__content">{contenu}</div>
            {total > pageSize && (
                <div className="ps-shopping__footer text-center">
                    <div className="ps-pagination">
                        <Pagination
                            total={total}
                            pageSize={pageSize}
                            current={page}
                            showSizeChanger={false}
                            responsive
                            onChange={(p) => {
                                aller({ page: p > 1 ? p : undefined });
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default ShopItems;
