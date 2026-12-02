'use client';
import React, { useEffect } from 'react';
import useProducCategory from '~/hooks/useProducCategory';
import SelectionProduits from './SelectionProduits';

/** Un carrousel par rayon, pour les trois rayons les plus fournis. */
export default function RayonsEnVedette({ nombre = 3 }) {
    const { categories, getCategories } = useProducCategory();
    useEffect(() => {
        getCategories();
    }, [getCategories]);
    return categories.slice(0, nombre).map((c) => (
        <SelectionProduits key={c.slug} titre={c.title} categorie={c.slug} lienTout={`/category/${c.slug}`} />
    ));
}
