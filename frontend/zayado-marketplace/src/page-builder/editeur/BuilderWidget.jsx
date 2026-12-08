'use client';
/**
 * Enveloppes d'édition des éléments du Canvas : sélection (contour), survol, barre d'outils, poignée de déplacement,
 * glisser-déposer, menu contextuel, redimensionnement des colonnes. Elles ajoutent ces comportements à l'élément
 * rendu par le moteur (cloneElement) sans changer sa structure : le Canvas garde la mise en page réelle.
 * BuilderSection et BuilderColumn (fichiers voisins) réutilisent EnveloppeNoeud.
 */
import React, { useRef } from 'react';
import { RACINE, position, trouver } from '../noyau/arbre';
import { valeur } from '../noyau/css';
import { REGISTRE } from '../registre';
import { cible, cibleFin, cibleFinPage, debuterGlisser, finirGlisser, objetGlisse } from './glisser';
import { estProtege, useContexteEditeur } from './operations';

const NOMS = { section: 'Section', colonne: 'Colonne', conteneur: 'Conteneur' };
export const nomNoeud = (n) => NOMS[n.type] || REGISTRE[n.type]?.nom || n.type;

function Outil({ titre, icone, onClick, danger, desactive, ...reste }) {
    return (
        <button type="button" className={`zbe-outil${danger ? ' zbe-outil--danger' : ''}`} disabled={desactive} title={titre}
            onClick={(e) => { e.stopPropagation(); onClick?.(e); }} aria-label={titre} {...reste}>
            <i className={icone} />
        </button>
    );
}

function BarreOutils({ n, variante }) {
    const ed = useContexteEditeur();
    const protege = estProtege(n);
    const glisser = (e) => {
        e.stopPropagation();
        debuterGlisser({ genre: 'deplacer', id: n.id, type: n.type }, e);
        ed.setGlisse(true);
    };
    return (
        <div className={`zbe-barre zbe-barre--${variante}`} onMouseDown={(e) => e.stopPropagation()} data-testid={`zbe-barre-${n.id}`}>
            <span className="zbe-barre__nom">{protege ? <i className="icon-lock" /> : null} {nomNoeud(n)}</span>
            <span className="zbe-outil zbe-outil--poignee" draggable onDragStart={glisser} onDragEnd={() => { finirGlisser(); ed.finGlisser(); }}
                title="Glisser pour déplacer" aria-label="Déplacer" data-testid={`zbe-poignee-${n.id}`}>
                <i className="icon-move" />
            </span>
            <Outil titre="Modifier" icone="icon-pencil" onClick={() => ed.selectionner(n.id)} />
            {variante === 'section' ? <Outil titre="Ajouter une colonne" icone="icon-plus" onClick={() => ed.ajouterColonne(n.id)} /> : null}
            <Outil titre="Monter" icone="icon-arrow-up" onClick={() => ed.cmd.monter(n.id)} />
            <Outil titre="Descendre" icone="icon-arrow-down" onClick={() => ed.cmd.descendre(n.id)} />
            <Outil titre={protege ? 'Composant système : duplication impossible' : 'Dupliquer'} icone="icon-copy" desactive={protege} onClick={() => ed.cmd.dupliquer(n.id)} data-testid={`zbe-dupliquer-${n.id}`} />
            <Outil titre={protege ? 'Composant système protégé' : 'Supprimer'} icone="icon-trash2" danger desactive={protege} onClick={() => ed.cmd.supprimer(n.id)} data-testid={`zbe-supprimer-${n.id}`} />
        </div>
    );
}

/** Poignée de redimensionnement entre une colonne et la suivante (largeurs en %, par appareil). */
function PoigneeLargeur({ n }) {
    const ed = useContexteEditeur();
    const depart = useRef(null);
    const pos = position(ed.docRef.current, n.id);
    const section = pos && trouver(ed.docRef.current, pos.parentId);
    const suivante = section?.children?.[pos.index + 1];
    if (!suivante) return null;
    const debut = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const el = e.currentTarget.parentElement;
        const inner = el.parentElement;
        const lc = el.getBoundingClientRect().width;
        const ls = el.nextElementSibling?.getBoundingClientRect().width || 0;
        const total = inner.getBoundingClientRect().width || 1;
        depart.current = { x: e.clientX, a: (lc / total) * 100, b: (ls / total) * 100, total };
        const doc = e.currentTarget.ownerDocument;
        const bouger = (ev) => {
            const d = depart.current;
            if (!d) return;
            const delta = ((ev.clientX - d.x) / d.total) * 100;
            const a = Math.max(5, Math.min(d.a + d.b - 5, d.a + delta));
            const b = d.a + d.b - a;
            ed.majLargeurs(n.id, suivante.id, Math.round(a * 10) / 10, Math.round(b * 10) / 10);
        };
        const fin = () => {
            depart.current = null;
            doc.removeEventListener('mousemove', bouger);
            doc.removeEventListener('mouseup', fin);
        };
        doc.addEventListener('mousemove', bouger);
        doc.addEventListener('mouseup', fin);
    };
    const largeur = valeur(n.settings?.style?.largeur, ed.appareil);
    return (
        <span className="zbe-poignee-largeur" onMouseDown={debut} title={`Largeur : ${largeur ? `${largeur} %` : 'automatique'} — glisser pour redimensionner`} data-testid={`zbe-largeur-${n.id}`} />
    );
}

export function EnveloppeNoeud({ n, variante, children }) {
    const ed = useContexteEditeur();
    if (!React.isValidElement(children)) return children;
    const selectionne = ed.selection === n.id;
    const horizontal = variante === 'colonne' || ed.horizontal(n.id);
    const props = {
        'data-zb-id': n.id,
        className: `${children.props.className || ''} zbe-noeud zbe-${variante}${selectionne ? ' zbe-selection' : ''}${estProtege(n) && variante === 'widget' ? ' zbe-systeme' : ''}`,
        onClick: (e) => {
            e.stopPropagation();
            ed.selectionner(n.id);
        },
        onMouseOver: (e) => {
            e.stopPropagation();
            ed.setSurvol(n.id);
        },
        onContextMenu: (e) => {
            e.preventDefault();
            e.stopPropagation();
            ed.selectionner(n.id);
            ed.ouvrirMenu({ x: e.clientX, y: e.clientY, id: n.id, vue: e.view });
        },
        onDragOver: (e) => {
            if (e.nativeEvent.zbTraite || !objetGlisse()) return;
            const c = cible(ed.docRef.current, n, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY, horizontal);
            if (!c) return;
            e.preventDefault();
            e.nativeEvent.zbTraite = true;
            ed.proposer(c);
        },
        onDrop: (e) => {
            if (e.nativeEvent.zbTraite) return;
            e.nativeEvent.zbTraite = true;
            e.preventDefault();
            e.stopPropagation();
            ed.deposer();
        },
    };
    if (variante === 'widget') {
        props.draggable = true;
        props.onDragStart = (e) => {
            e.stopPropagation();
            debuterGlisser({ genre: 'deplacer', id: n.id, type: n.type }, e);
            ed.setGlisse(true);
        };
        props.onDragEnd = () => {
            finirGlisser();
            ed.finGlisser();
        };
    }
    // Barre d'outils et poignée toujours présentes, affichées par CSS au survol (classe posée sans rendu React)
    // ou à la sélection : le survol ne provoque aucun nouveau rendu de la page.
    const extras = [
        <BarreOutils key="zbe-barre" n={n} variante={variante} />,
        variante === 'colonne' ? <PoigneeLargeur key="zbe-largeur" n={n} /> : null,
    ];
    return React.cloneElement(children, props, children.props.children, ...extras);
}

export default function BuilderWidget({ n, children }) {
    return <EnveloppeNoeud n={n} variante="widget">{children}</EnveloppeNoeud>;
}

/** Zone de dépôt en fin de conteneur (section, colonne, conteneur) ; visible et cliquable quand il est vide. */
export function FinConteneur({ n }) {
    const ed = useContexteEditeur();
    if (n.type === 'section') return null; // une section accepte ses colonnes : poignées et barre d'outils
    const vide = !(n.children || []).length;
    const actif = ed.cibleDepot?.ancre === n.id && ed.cibleDepot?.cote === 'dedans';
    return (
        <div className={`zbe-fin${vide ? ' zbe-fin--vide' : ''}${actif ? ' zbe-fin--active' : ''}`}
            onDragOver={(e) => {
                if (e.nativeEvent.zbTraite || !objetGlisse()) return;
                const c = cibleFin(ed.docRef.current, n);
                if (!c) return;
                e.preventDefault();
                e.nativeEvent.zbTraite = true;
                ed.proposer(c);
            }}
            onDrop={(e) => {
                if (e.nativeEvent.zbTraite) return;
                e.nativeEvent.zbTraite = true;
                e.preventDefault();
                e.stopPropagation();
                ed.deposer();
            }}
            onClick={(e) => {
                if (!vide) return;
                e.stopPropagation();
                ed.selectionner(n.id);
                ed.ouvrirBibliotheque();
            }}
            data-testid={`zbe-fin-${n.id}`}>
            {vide ? <span><i className="icon-plus-circle" /> Glissez un widget ici</span> : null}
        </div>
    );
}

const STRUCTURES = [
    { cols: [100], titre: '1 colonne' },
    { cols: [50, 50], titre: '2 colonnes' },
    { cols: [33.33, 33.33, 33.34], titre: '3 colonnes' },
    { cols: [25, 25, 25, 25], titre: '4 colonnes' },
    { cols: [33.33, 66.67], titre: '1/3 + 2/3' },
    { cols: [66.67, 33.33], titre: '2/3 + 1/3' },
    { cols: [25, 75], titre: '1/4 + 3/4' },
    { cols: [25, 50, 25], titre: '1/4 + 1/2 + 1/4' },
];

export function FinPage() {
    const ed = useContexteEditeur();
    const actif = ed.cibleDepot?.ancre === RACINE;
    return (
        <div className={`zbe-fin-page${actif ? ' zbe-fin-page--active' : ''}`}
            onDragOver={(e) => {
                if (e.nativeEvent.zbTraite || !objetGlisse()) return;
                const c = cibleFinPage(ed.docRef.current);
                if (!c) return;
                e.preventDefault();
                e.nativeEvent.zbTraite = true;
                ed.proposer(c);
            }}
            onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                ed.deposer();
            }}
            data-testid="zbe-fin-page">
            <p><i className="icon-plus-circle" /> Glissez un widget ici, ou choisissez une structure :</p>
            <div className="zbe-structures">
                {STRUCTURES.map((s) => (
                    <button type="button" key={s.titre} title={s.titre} onClick={(e) => { e.stopPropagation(); ed.ajouterSection(s.cols); }} data-testid={`zbe-structure-${s.cols.length}-${Math.round(s.cols[0])}`}>
                        {s.cols.map((c, i) => <span key={i} style={{ flex: `0 0 calc(${c}% - 3px)` }} />)}
                    </button>
                ))}
            </div>
        </div>
    );
}

export { STRUCTURES };
