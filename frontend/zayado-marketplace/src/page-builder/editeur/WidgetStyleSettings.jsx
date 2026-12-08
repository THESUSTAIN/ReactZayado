'use client';
/** Onglet « Style » : styles propres au widget puis styles communs (typographie, fond, bordure, dimensions). */
import React from 'react';
import { GROUPES_STYLE } from '../registre/controles';
import { definition } from '../registre';
import { Controle, Groupe } from './Controles';

export default function WidgetStyleSettings({ n, ed }) {
    const d = definition(n.type);
    const s = n.settings?.style || {};
    const maj = (cle, v) => ed.majReglage(n.id, 'style', cle, v);
    const propres = (d?.style || []).filter(Boolean);
    const communs = n.type === 'colonne'
        ? GROUPES_STYLE.map((g) => ({ ...g, controles: g.controles.filter((x) => x.cle !== 'largeur') }))
        : GROUPES_STYLE;
    return (
        <>
            {propres.map((g, i) => (
                <Groupe key={g.titre} titre={g.titre} ouvert={i === 0}>
                    {g.controles.map((x) => <Controle key={x.cle} controle={x} valeurs={s} appareil={ed.appareil} setAppareil={ed.setAppareil} onChange={maj} />)}
                </Groupe>
            ))}
            {communs.map((g, i) => (
                <Groupe key={g.titre} titre={g.titre} ouvert={!propres.length && i === 0} testid={`zbe-groupe-style-${i}`}>
                    {g.controles.map((x) => <Controle key={x.cle} controle={x} valeurs={s} appareil={ed.appareil} setAppareil={ed.setAppareil} onChange={maj} />)}
                </Groupe>
            ))}
        </>
    );
}
