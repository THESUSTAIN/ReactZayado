'use client';
/** Section dans le Canvas : contour, barre d'outils (déplacer, ajouter une colonne, monter, dupliquer, supprimer). */
import React from 'react';
import { EnveloppeNoeud } from './BuilderWidget';

export default function BuilderSection({ n, children }) {
    return <EnveloppeNoeud n={n} variante="section">{children}</EnveloppeNoeud>;
}
