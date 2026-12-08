'use client';
/**
 * Glisser-déposer du Page Builder (HTML5 natif : souris ; sur écran tactile, toucher un widget de la bibliothèque
 * l'ajoute après l'élément sélectionné, et les commandes Monter / Descendre déplacent les éléments).
 *
 * L'objet glissé est gardé ici (le dataTransfer n'est pas lisible pendant le survol) :
 *   { genre: 'nouveau', type } · { genre: 'deplacer', id, type } · { genre: 'modele', noeud }
 * cible(…) calcule, pour l'élément survolé, où l'objet serait inséré : { parentId, index, ancre, cote, vide }.
 */
import { RACINE, chemin, peutContenir, position, trouver } from '../noyau/arbre';

let glisse = null;
export const MIME = 'application/x-zayado-builder';
export const debuterGlisser = (objet, e) => {
    glisse = objet;
    try {
        e.dataTransfer.setData(MIME, JSON.stringify({ genre: objet.genre }));
        e.dataTransfer.setData('text/plain', objet.type || 'element');
        e.dataTransfer.effectAllowed = objet.genre === 'deplacer' ? 'move' : 'copy';
    } catch {
        /* navigateur sans dataTransfer complet */
    }
};
export const objetGlisse = () => glisse;
export const finirGlisser = () => {
    glisse = null;
};

const typeGlisse = (o) => (o?.genre === 'modele' ? o.noeud?.type : o?.type);

/**
 * n : nœud survolé ; rect : sa boîte ; x, y : pointeur (mêmes coordonnées) ; horizontal : voisins côte à côte.
 * Renvoie la position d'insertion valable la plus proche, en remontant vers les ancêtres si besoin.
 */
export function cible(doc, n, rect, x, y, horizontal = false) {
    const o = glisse;
    const t = typeGlisse(o);
    if (!o || !t || !n) return null;
    // Interdit : déposer un élément dans lui-même ou ses descendants.
    if (o.genre === 'deplacer' && chemin(doc, n.id).some((a) => a.id === o.id)) return null;
    const avant = horizontal ? x < rect.left + rect.width / 2 : y < rect.top + rect.height / 2;
    let courant = n;
    let cote = avant ? 'avant' : 'apres';
    // Remonte jusqu'à un parent qui accepte le type glissé.
    for (let i = 0; i < 6 && courant; i += 1) {
        const pos = position(doc, courant.id);
        if (!pos) return null;
        if (peutContenir(pos.parentType, t)) {
            return { parentId: pos.parentId, index: pos.index + (cote === 'avant' ? 0 : 1), ancre: courant.id, cote };
        }
        courant = pos.parentId === RACINE ? null : trouver(doc, pos.parentId);
    }
    // Section survolée par une section : avant / après la section racine de l'élément.
    if (t === 'section') {
        const racine = chemin(doc, n.id)[0];
        const pos = racine && position(doc, racine.id);
        if (pos) return { parentId: RACINE, index: pos.index + (avant ? 0 : 1), ancre: racine.id, cote: avant ? 'avant' : 'apres' };
    }
    return null;
}

/** Dépôt dans un conteneur vide (ou à la fin d'un conteneur). */
export function cibleFin(doc, conteneur) {
    const t = typeGlisse(glisse);
    if (!t || !conteneur) return null;
    if (glisse.genre === 'deplacer' && (glisse.id === conteneur.id || chemin(doc, conteneur.id).some((a) => a.id === glisse.id))) return null;
    if (!peutContenir(conteneur.type, t)) return null;
    return { parentId: conteneur.id, index: (conteneur.children || []).length, ancre: conteneur.id, cote: 'dedans', vide: !(conteneur.children || []).length };
}

/** Fin de page : nouvelle section (un widget glissé y est enveloppé dans une section d'une colonne). */
export function cibleFinPage(doc) {
    const t = typeGlisse(glisse);
    if (!t) return null;
    return { parentId: RACINE, index: (doc.sections || []).length, ancre: RACINE, cote: 'fin', nouvelleSection: t !== 'section' };
}
