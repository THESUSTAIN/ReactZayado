'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import useGetProducts from '~/hooks/useGetProducts';

/** Affiché tant qu'aucun produit n'est en ligne : rien de factice, une invitation honnête. */
export default function CatalogueVide() {
    const { loading, error, meta, getStrapiProducts } = useGetProducts();
    useEffect(() => {
        getStrapiProducts({ pagination: { pageSize: 1 } });
    }, [getStrapiProducts]);
    if (loading || !meta) {
        if (error) {
            return (
                <div className="ps-container zy-vide" role="alert">
                    <h3>Le catalogue est momentanément indisponible</h3>
                    <p>Réessayez dans quelques instants.</p>
                </div>
            );
        }
        return null;
    }
    if (meta.pagination.total > 0) return null;
    return (
        <div className="ps-container zy-vide">
            <h3>Les premières boutiques s'installent</h3>
            <p>Aucun produit n'est encore en ligne. Revenez bientôt, ou ouvrez votre boutique dès maintenant.</p>
            <Link className="ps-btn" href="/vendor/become-a-vendor">
                Vendre sur Zayado
            </Link>
        </div>
    );
}
