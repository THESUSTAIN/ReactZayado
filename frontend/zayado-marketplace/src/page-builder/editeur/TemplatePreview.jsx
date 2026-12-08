'use client';
/**
 * Aperçu d'un template : schéma léger (vignette, sans appel réseau) et aperçu réel (moteur de la vitrine, réduit).
 */
import React, { useMemo } from 'react';
import RenduPage from '../rendu/Rendu';
import { definition } from '../registre';

/** Vignette : une bande par section, une case par colonne, le nom des widgets. */
export function Schema({ doc }) {
    return (
        <div className="zbe-schema" aria-hidden>
            {(doc?.sections || []).slice(0, 9).map((s) => (
                <div key={s.id} className="zbe-schema__section">
                    {(s.children || []).map((c) => (
                        <div key={c.id} className="zbe-schema__colonne" style={{ flex: `${Number(c.settings?.style?.largeur?.d) || 50} 1 0` }}>
                            {(c.children || []).slice(0, 3).map((x) => (
                                <span key={x.id} className={`zbe-schema__w zbe-schema__w--${x.type}`}>
                                    <i className={definition(x.type)?.icone} /> {definition(x.type)?.nom}
                                </span>
                            ))}
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}

/** Aperçu réel réduit (le contenu est lu au catalogue, comme sur la vitrine). */
export default function TemplatePreview({ doc, contexte }) {
    const ctx = useMemo(() => ({ ...contexte, edition: true, appareil: 'd' }), [contexte]);
    return (
        <div className="zbe-apercu-template" data-testid="zbe-apercu-template">
            <div className="zbe-apercu-template__echelle">
                <RenduPage doc={doc} contexte={ctx} />
            </div>
        </div>
    );
}
