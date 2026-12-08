'use client';
/** Onglet « Avancé » : marges, position, visibilité responsive, animation, conditions d'affichage, CSS. */
import React from 'react';
import { GROUPES_AVANCE } from '../registre/controles';
import { Controle, Groupe } from './Controles';

export default function WidgetAdvancedSettings({ n, ed }) {
    const a = n.settings?.avance || {};
    const maj = (cle, v) => ed.majReglage(n.id, 'avance', cle, v);
    return GROUPES_AVANCE.map((g, i) => (
        <Groupe key={g.titre} titre={g.titre} ouvert={i === 0} testid={`zbe-groupe-avance-${i}`}>
            {g.controles.map((x) => <Controle key={x.cle} controle={x} valeurs={a} appareil={ed.appareil} setAppareil={ed.setAppareil} onChange={maj} />)}
        </Groupe>
    ));
}
