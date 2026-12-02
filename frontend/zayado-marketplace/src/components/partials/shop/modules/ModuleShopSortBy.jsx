import React from 'react';

export const TRIS = [
    { valeur: 'recent', texte: 'Les plus récents' },
    { valeur: 'prix_asc', texte: 'Prix croissant' },
    { valeur: 'prix_desc', texte: 'Prix décroissant' },
    { valeur: 'titre', texte: 'Ordre alphabétique' },
];

const ModuleShopSortBy = ({ valeur = 'recent', onChange }) => (
    <select
        className="ps-select form-control"
        value={valeur}
        aria-label="Trier les produits"
        onChange={(e) => onChange?.(e.target.value)}>
        {TRIS.map((t) => (
            <option key={t.valeur} value={t.valeur}>
                {t.texte}
            </option>
        ))}
    </select>
);

export default ModuleShopSortBy;
