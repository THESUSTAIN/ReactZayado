'use client';
/**
 * Commandes de l'éditeur sur les éléments (Modifier, Dupliquer, Supprimer, Copier, Coller, Monter, Descendre,
 * déposer depuis la bibliothèque, déplacer). Les composants système restent protégés ici comme au backend :
 * jamais supprimés, dupliqués, copiés ni enregistrés comme modèles.
 */
import { createContext, useContext } from 'react';
import { message } from 'antd';
import { RACINE, cloner, contientSysteme, deplacer, dupliquer, inserer, monterDescendre, nouvelId, nouvelleSection, position, retirer, trouver } from '../noyau/arbre';
import { nouveauNoeud } from '../registre';

export const ContexteEditeur = createContext(null);
export const useContexteEditeur = () => useContext(ContexteEditeur);

export const estProtege = (n) => contientSysteme(n);

const prefixe = (type) => (type === 'section' ? 'sec' : type === 'colonne' ? 'col' : 'w');

/** Nœud prêt à insérer pour un objet glissé ou ajouté (nouveau widget, modèle, presse-papiers). */
export function noeudPour(objet) {
    if (objet.genre === 'modele') return cloner(objet.noeud);
    if (objet.type === 'section') return nouvelleSection(1);
    return nouveauNoeud(objet.type, nouvelId(prefixe(objet.type)));
}

export function insererA(doc, cibleDepot, noeud) {
    if (cibleDepot.nouvelleSection) {
        const s = nouvelleSection(1, noeud);
        return { doc: inserer(doc, RACINE, cibleDepot.index, s), id: noeud.id };
    }
    return { doc: inserer(doc, cibleDepot.parentId, cibleDepot.index, noeud), id: noeud.id };
}

/** Dépôt d'un objet glissé à la cible calculée. */
export function deposer(doc, objet, cibleDepot) {
    if (!objet || !cibleDepot) return null;
    if (objet.genre === 'deplacer') {
        const n = trouver(doc, objet.id);
        if (!n) return null;
        if (cibleDepot.nouvelleSection) {
            if (n.type === 'section') return { doc: deplacer(doc, n.id, RACINE, cibleDepot.index), id: n.id };
            const sans = retirer(doc, n.id);
            return { doc: inserer(sans, RACINE, (sans.sections || []).length, nouvelleSection(1, n)), id: n.id };
        }
        return { doc: deplacer(doc, objet.id, cibleDepot.parentId, cibleDepot.index), id: objet.id };
    }
    return insererA(doc, cibleDepot, noeudPour(objet));
}

/** Ajout « au toucher » : après l'élément sélectionné (ou à la fin de la page). */
export function ajouterApresSelection(doc, selection, objet) {
    const noeud = noeudPour(objet);
    const sel = selection && trouver(doc, selection);
    if (sel && noeud.type !== 'section') {
        if ((sel.type === 'colonne' || sel.type === 'conteneur')) {
            return { doc: inserer(doc, sel.id, (sel.children || []).length, noeud), id: noeud.id };
        }
        const pos = position(doc, sel.id);
        if (pos && pos.parentType !== RACINE && pos.parentType !== 'section') {
            return { doc: inserer(doc, pos.parentId, pos.index + 1, noeud), id: noeud.id };
        }
        if (sel.type === 'section' && sel.children?.[0]) {
            const col = sel.children[0];
            return { doc: inserer(doc, col.id, (col.children || []).length, noeud), id: noeud.id };
        }
    }
    if (noeud.type === 'section') {
        const pos = sel ? position(doc, (sel.type === 'section' ? sel : null)?.id || '') : null;
        return { doc: inserer(doc, RACINE, pos ? pos.index + 1 : (doc.sections || []).length, noeud), id: noeud.id };
    }
    return insererA(doc, { nouvelleSection: true, index: (doc.sections || []).length }, noeud);
}

export function commandes({ appliquer, docRef, selectionner, copier, lirePressePapiers, enregistrerModele }) {
    const doc = () => docRef.current;
    return {
        dupliquer(id) {
            const n = trouver(doc(), id);
            if (!n) return;
            if (estProtege(n)) return message.warning('Composant système : il ne peut pas être dupliqué.');
            const r = dupliquer(doc(), id);
            appliquer(r.doc, { selection: r.id });
            return undefined;
        },
        supprimer(id) {
            const n = trouver(doc(), id);
            if (!n) return;
            if (estProtege(n)) return message.warning('Composant système protégé : il ne peut pas être supprimé.');
            appliquer(retirer(doc(), id), { selection: null });
            return undefined;
        },
        copier(id) {
            const n = trouver(doc(), id);
            if (!n) return;
            if (estProtege(n)) return message.warning('Composant système : il ne peut pas être copié.');
            copier(n);
            message.success('Élément copié.');
            return undefined;
        },
        coller(id) {
            const n = lirePressePapiers();
            if (!n) return message.info('Le presse-papiers est vide.');
            const d = doc();
            const sel = id ? trouver(d, id) : null;
            let r;
            if (n.type === 'section') {
                const pos = sel ? position(d, (sel.type === 'section' ? sel.id : null) || '') : null;
                r = { doc: inserer(d, RACINE, pos ? pos.index + 1 : (d.sections || []).length, n), id: n.id };
            } else if (n.type === 'colonne') {
                const sec = sel?.type === 'section' ? sel : sel?.type === 'colonne' ? trouver(d, position(d, sel.id).parentId) : null;
                if (!sec) return message.info('Sélectionnez une section ou une colonne pour coller une colonne.');
                r = { doc: inserer(d, sec.id, (sec.children || []).length, n), id: n.id };
            } else {
                r = ajouterApresSelection(d, id, { genre: 'modele', noeud: n });
            }
            appliquer(r.doc, { selection: r.id });
            return undefined;
        },
        collerStyle(id) {
            const n = lirePressePapiers();
            if (!n) return message.info('Le presse-papiers est vide.');
            appliquer((d) => {
                const cibleNoeud = trouver(d, id);
                if (!cibleNoeud) return d;
                const maj = (liste) => liste.map((x) => (x.id === id ? { ...x, settings: { ...x.settings, style: { ...(n.settings?.style || {}) }, avance: { ...(x.settings?.avance || {}), ...(n.settings?.avance || {}), css_id: x.settings?.avance?.css_id } } } : x.children ? { ...x, children: maj(x.children) } : x));
                return { ...d, sections: maj(d.sections) };
            });
            return undefined;
        },
        monter(id) {
            appliquer(monterDescendre(doc(), id, -1));
        },
        descendre(id) {
            appliquer(monterDescendre(doc(), id, 1));
        },
        enregistrerModele(id) {
            const n = trouver(doc(), id);
            if (!n) return;
            if (estProtege(n)) return message.warning('Un composant système ne s’enregistre pas comme modèle.');
            enregistrerModele?.(n);
            return undefined;
        },
        selectionner,
    };
}
