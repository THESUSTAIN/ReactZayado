'use client';
/**
 * Une catégorie de la bibliothèque : tuiles glissables vers le Canvas (souris) ; un clic (ou un toucher) ajoute le
 * widget après l'élément sélectionné.
 */
import React, { useState } from 'react';
import { debuterGlisser, finirGlisser } from './glisser';

export function Tuile({ d, ajouter, setGlisse, finGlisser }) {
    return (
        <button type="button" className="zbe-tuile" draggable title={d.description}
            onDragStart={(e) => { debuterGlisser({ genre: 'nouveau', type: d.type }, e); setGlisse(true); }}
            onDragEnd={() => { finirGlisser(); finGlisser(); }}
            onClick={() => ajouter({ genre: 'nouveau', type: d.type })}
            data-testid={`zbe-tuile-${d.type}`}>
            <i className={d.icone} />
            <span>{d.nom}</span>
            {d.systeme ? <i className="icon-lock zbe-tuile__cadenas" /> : null}
        </button>
    );
}

export default function WidgetCategory({ titre, widgets, ouvertDefaut = true, ...reste }) {
    const [ouvert, setOuvert] = useState(ouvertDefaut);
    if (!widgets.length) return null;
    return (
        <section className="zbe-categorie" data-testid={`zbe-categorie-${titre}`}>
            <button type="button" className="zbe-categorie__titre" onClick={() => setOuvert(!ouvert)}>
                {titre} <small>{widgets.length}</small>
                <i className={ouvert ? 'icon-chevron-up' : 'icon-chevron-down'} />
            </button>
            {ouvert ? (
                <div className="zbe-tuiles">
                    {widgets.map((d) => <Tuile key={d.type} d={d} {...reste} />)}
                </div>
            ) : null}
        </section>
    );
}
