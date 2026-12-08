'use client';
/** Onglet « Contenu » : contrôles propres à l'élément (registre) ; section et colonne : disposition. */
import React from 'react';
import { Alert } from 'antd';
import { definition, erreursNoeud } from '../registre';
import { Controle, Groupe } from './Controles';

export const CONTENU_SECTION = [
    { cle: 'balise', libelle: 'Balise HTML', type: 'choix', options: ['section', 'header', 'footer', 'aside', 'div'].map((v) => ({ value: v, label: `<${v}>` })) },
];
export const DISPOSITION_SECTION = [
    { cle: 'largeur_contenu', libelle: 'Largeur du contenu', type: 'boutons', options: [{ value: '', label: 'Encadrée' }, { value: 'pleine', label: 'Pleine largeur' }] },
    { cle: 'largeur_contenu_px', libelle: 'Largeur maximale du contenu (px)', type: 'nombre', min: 300, max: 2400, si: (s) => s.largeur_contenu !== 'pleine' },
    { cle: 'espace_colonnes', libelle: 'Espace entre colonnes (px)', type: 'curseur', min: 0, max: 100, responsive: true },
    { cle: 'alignement_vertical', libelle: 'Alignement vertical des colonnes', type: 'choix', options: [{ value: '', label: 'Étirées' }, { value: 'flex-start', label: 'Haut' }, { value: 'center', label: 'Centre' }, { value: 'flex-end', label: 'Bas' }] },
    { cle: 'hauteur_min', libelle: 'Hauteur minimale (px)', type: 'nombre', responsive: true, min: 0, max: 2000 },
    { cle: 'empiler', libelle: 'Empiler les colonnes', type: 'interrupteur', responsive: true, aide: 'Par défaut, les colonnes s’empilent sur mobile.' },
];
export const DISPOSITION_COLONNE = [
    { cle: 'largeur', libelle: 'Largeur de la colonne (%)', type: 'curseur', min: 5, max: 100, pas: 0.5, responsive: true },
    { cle: 'alignement_vertical', libelle: 'Alignement vertical du contenu', type: 'choix', options: [{ value: '', label: 'Haut' }, { value: 'center', label: 'Centre' }, { value: 'flex-end', label: 'Bas' }, { value: 'space-between', label: 'Réparti' }] },
];

export default function WidgetContentSettings({ n, ed, contexte }) {
    const d = definition(n.type);
    const c = n.settings?.contenu || {};
    const s = n.settings?.style || {};
    const maj = (onglet) => (cle, v) => ed.majReglage(n.id, onglet, cle, v);
    if (n.type === 'section') {
        return (
            <>
                <Groupe titre="Disposition" ouvert testid="zbe-groupe-disposition">
                    {DISPOSITION_SECTION.map((x) => <Controle key={x.cle} controle={x} valeurs={s} appareil={ed.appareil} setAppareil={ed.setAppareil} onChange={maj('style')} />)}
                </Groupe>
                <Groupe titre="Structure HTML">
                    {CONTENU_SECTION.map((x) => <Controle key={x.cle} controle={x} valeurs={c} appareil={ed.appareil} onChange={maj('contenu')} />)}
                </Groupe>
            </>
        );
    }
    if (n.type === 'colonne') {
        return (
            <Groupe titre="Disposition" ouvert testid="zbe-groupe-disposition">
                {DISPOSITION_COLONNE.map((x) => <Controle key={x.cle} controle={x} valeurs={s} appareil={ed.appareil} setAppareil={ed.setAppareil} onChange={maj('style')} />)}
            </Groupe>
        );
    }
    const controles = typeof d?.contenu === 'function' ? d.contenu(contexte) : d?.contenu || [];
    const erreurs = erreursNoeud(n);
    return (
        <>
            {d?.systeme ? (
                <Alert type="info" showIcon className="zbe-alerte" title="Composant métier protégé"
                    description="Il ne peut être ni supprimé, ni dupliqué. Vous pouvez le déplacer et régler sa disposition." />
            ) : null}
            {erreurs.length ? <Alert type="warning" showIcon className="zbe-alerte" title={erreurs.join(' ')} /> : null}
            {controles.length ? (
                <Groupe titre={d?.systeme ? 'Disposition du module' : 'Contenu'} ouvert testid="zbe-groupe-contenu">
                    {controles.map((x) => <Controle key={x.cle} controle={x} valeurs={c} appareil={ed.appareil} setAppareil={ed.setAppareil} onChange={maj('contenu')} />)}
                </Groupe>
            ) : (
                <p className="zbe-vide-panneau">Aucun réglage de contenu pour cet élément.</p>
            )}
        </>
    );
}
