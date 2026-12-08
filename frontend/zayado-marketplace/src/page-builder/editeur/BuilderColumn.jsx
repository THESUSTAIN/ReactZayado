'use client';
/** Colonne dans le Canvas : contour, barre d'outils, poignée de largeur entre deux colonnes, zone de dépôt. */
import React from 'react';
import { EnveloppeNoeud } from './BuilderWidget';

export default function BuilderColumn({ n, children }) {
    return <EnveloppeNoeud n={n} variante={n.type === 'conteneur' ? 'widget' : 'colonne'}>{children}</EnveloppeNoeud>;
}
