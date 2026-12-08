'use client';
/**
 * Panneau de droite : réglages de l'élément sélectionné en trois onglets (Contenu, Style, Avancé), avec son chemin
 * (Section › Colonne › Widget) cliquable. Sans sélection : Paramètres de la page.
 */
import React, { useState } from 'react';
import { Tabs } from 'antd';
import { chemin, trouver } from '../noyau/arbre';
import { definition } from '../registre';
import { nomNoeud } from './BuilderWidget';
import WidgetContentSettings from './WidgetContentSettings';
import WidgetStyleSettings from './WidgetStyleSettings';
import WidgetAdvancedSettings from './WidgetAdvancedSettings';
import { estProtege } from './operations';

export default function WidgetSettingsPanel({ ed, doc, contexte, parametresPage }) {
    const [onglet, setOnglet] = useState('contenu');
    const n = ed.selection ? trouver(doc, ed.selection) : null;
    if (!n) return parametresPage;
    const d = definition(n.type);
    const fil = chemin(doc, n.id);
    return (
        <div className="zbe-reglages" data-testid="zbe-reglages">
            <div className="zbe-reglages__tete">
                <i className={d?.icone || (n.type === 'colonne' ? 'icon-border-vertical' : 'icon-border-outer')} />
                <div>
                    <strong data-testid="zbe-reglages-nom">{nomNoeud(n)}</strong>
                    <nav className="zbe-fil">
                        {fil.map((x, i) => (
                            <React.Fragment key={x.id}>
                                {i ? <span> › </span> : null}
                                <button type="button" onClick={() => ed.selectionner(x.id)} className={x.id === n.id ? 'actif' : ''}>{nomNoeud(x)}</button>
                            </React.Fragment>
                        ))}
                    </nav>
                </div>
                <div className="zbe-reglages__actions">
                    {!estProtege(n) ? (
                        <>
                            <button type="button" title="Dupliquer" onClick={() => ed.cmd.dupliquer(n.id)}><i className="icon-copy" /></button>
                            <button type="button" title="Supprimer" onClick={() => ed.cmd.supprimer(n.id)} data-testid="zbe-panneau-supprimer"><i className="icon-trash2" /></button>
                        </>
                    ) : <i className="icon-lock" title="Composant protégé" />}
                    <button type="button" title="Fermer" onClick={() => ed.selectionner(null)}><i className="icon-cross" /></button>
                </div>
            </div>
            <Tabs
                activeKey={onglet}
                onChange={setOnglet}
                centered
                size="small"
                items={[
                    { key: 'contenu', label: <span data-testid="zbe-onglet-contenu"><i className="icon-pencil" /> Contenu</span>, children: <WidgetContentSettings n={n} ed={ed} contexte={contexte} /> },
                    { key: 'style', label: <span data-testid="zbe-onglet-style"><i className="icon-palette" /> Style</span>, children: <WidgetStyleSettings n={n} ed={ed} /> },
                    { key: 'avance', label: <span data-testid="zbe-onglet-avance"><i className="icon-cog" /> Avancé</span>, children: <WidgetAdvancedSettings n={n} ed={ed} /> },
                ]}
            />
        </div>
    );
}
