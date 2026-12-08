'use client';
/**
 * Bibliothèque de widgets (panneau de gauche) : recherche, catégories (Structure, Éléments de base, Marketplace,
 * Commerce, Navigation, Composants système), modèles enregistrés. Glisser-déposer vers le Canvas, ou clic pour ajouter.
 * Les composants système n'apparaissent que sur les pages qui les exigent, et une seule fois.
 */
import React, { useState } from 'react';
import { Empty, Popconfirm } from 'antd';
import { compterTypes } from '../noyau/arbre';
import { CATEGORIES, widgetsDe } from '../registre';
import { debuterGlisser, finirGlisser } from './glisser';
import WidgetCategory from './WidgetCategory';
import WidgetSearch, { correspond } from './WidgetSearch';
import { STRUCTURES } from './BuilderWidget';

export default function WidgetLibrary({ ed, doc, exigences = {}, modeles = [], supprimerModele }) {
    const [q, setQ] = useState('');
    const [vue, setVue] = useState('widgets');
    const communs = { ajouter: ed.ajouterObjet, setGlisse: ed.setGlisse, finGlisser: ed.finGlisser };
    const filtrer = (cat) => widgetsDe(cat).filter((d) => {
        if (d.systeme && !(exigences[d.type] && compterTypes(doc, d.type) < exigences[d.type])) return false;
        return correspond(d, q);
    });
    const modelesFiltres = modeles.filter((m) => !q || m.nom.toLowerCase().includes(q.toLowerCase()));
    return (
        <div className="zbe-bibliotheque" data-testid="zbe-bibliotheque">
            <div className="zbe-bibliotheque__onglets">
                <button type="button" className={vue === 'widgets' ? 'actif' : ''} onClick={() => setVue('widgets')} data-testid="zbe-vue-widgets">Widgets</button>
                <button type="button" className={vue === 'modeles' ? 'actif' : ''} onClick={() => setVue('modeles')} data-testid="zbe-vue-modeles">Mes modèles ({modeles.length})</button>
            </div>
            <WidgetSearch value={q} onChange={setQ} />
            {vue === 'widgets' ? (
                <div className="zbe-bibliotheque__liste">
                    {!q ? (
                        <section className="zbe-categorie">
                            <div className="zbe-categorie__titre zbe-categorie__titre--fixe">Nouvelle section</div>
                            <div className="zbe-structures zbe-structures--bibliotheque">
                                {STRUCTURES.map((s) => (
                                    <button type="button" key={s.titre} title={s.titre} onClick={() => ed.ajouterSection(s.cols)} data-testid={`zbe-biblio-structure-${s.cols.length}-${Math.round(s.cols[0])}`}>
                                        {s.cols.map((c, i) => <span key={i} style={{ flex: `0 0 calc(${c}% - 3px)` }} />)}
                                    </button>
                                ))}
                            </div>
                        </section>
                    ) : null}
                    {CATEGORIES.map((c) => (
                        <WidgetCategory key={c.id} titre={c.nom} widgets={filtrer(c.id)} {...communs} />
                    ))}
                    {CATEGORIES.every((c) => !filtrer(c.id).length) ? <Empty description="Aucun widget ne correspond." /> : null}
                </div>
            ) : (
                <div className="zbe-bibliotheque__liste">
                    {modelesFiltres.length ? modelesFiltres.map((m) => (
                        <div key={m.id} className="zbe-modele" draggable
                            onDragStart={(e) => { debuterGlisser({ genre: 'modele', noeud: m.noeud }, e); ed.setGlisse(true); }}
                            onDragEnd={() => { finirGlisser(); ed.finGlisser(); }}
                            data-testid={`zbe-modele-${m.id}`}>
                            <i className={m.noeud?.type === 'section' ? 'icon-border-outer' : 'icon-layers'} />
                            <span>{m.nom}</span>
                            <button type="button" title="Insérer" onClick={() => ed.ajouterObjet({ genre: 'modele', noeud: m.noeud })}><i className="icon-plus" /></button>
                            <Popconfirm title="Supprimer ce modèle ?" onConfirm={() => supprimerModele(m.id)} okText="Supprimer" cancelText="Annuler">
                                <button type="button" title="Supprimer"><i className="icon-trash2" /></button>
                            </Popconfirm>
                        </div>
                    )) : <Empty description="Aucun modèle. Clic droit sur un élément › « Enregistrer comme modèle »." />}
                </div>
            )}
        </div>
    );
}
