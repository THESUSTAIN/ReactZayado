'use client';
import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import useGetProducts from '~/hooks/useGetProducts';

/** Produits d'une liste locale (favoris, comparateur), relus dans le catalogue, ordre conservé. */
export default function useListe(groupe) {
    const items = useSelector(({ ecomerce }) => ecomerce[groupe]) || [];
    const { loading, error, products, getStrapiProducts } = useGetProducts();
    const cle = items.map((i) => i.id).join(',');
    useEffect(() => {
        if (cle) getStrapiProducts({ pagination: { pageSize: 48 }, filters: { id: { $in: cle.split(',') } } });
    }, [cle, getStrapiProducts]);
    return { items, chargement: Boolean(cle) && loading, erreur: error, produits: cle ? products : [] };
}
