'use client';
/**
 * État de l'éditeur : document en cours, sélection, appareil, historique (Annuler / Rétablir), presse-papiers.
 * Chaque modification passe par appliquer(fn) : le document précédent rejoint l'historique (100 pas). Les saisies
 * rapides d'un même réglage (frappe au clavier) sont regroupées en un seul pas (clé de fusion, 800 ms).
 */
import { useCallback, useMemo, useReducer, useRef } from 'react';
import { cloner, documentVide } from '../noyau/arbre';

const LIMITE = 100;
const CLE_PP = 'zayado-builder-presse-papiers';

function reducteur(etat, action) {
    switch (action.type) {
        case 'charger':
            return { ...etat, doc: action.doc, passe: [], futur: [], modifie: false, selection: null };
        case 'appliquer': {
            if (action.doc === etat.doc) return etat;
            const passe = action.fusion ? etat.passe : [...etat.passe, etat.doc].slice(-LIMITE);
            return { ...etat, doc: action.doc, passe, futur: [], modifie: true, selection: action.selection !== undefined ? action.selection : etat.selection };
        }
        case 'annuler': {
            if (!etat.passe.length) return etat;
            const precedent = etat.passe[etat.passe.length - 1];
            return { ...etat, doc: precedent, passe: etat.passe.slice(0, -1), futur: [etat.doc, ...etat.futur], modifie: true };
        }
        case 'retablir': {
            if (!etat.futur.length) return etat;
            const [suivant, ...reste] = etat.futur;
            return { ...etat, doc: suivant, passe: [...etat.passe, etat.doc], futur: reste, modifie: true };
        }
        case 'enregistre':
            return { ...etat, modifie: etat.doc === action.doc ? false : etat.modifie };
        case 'selectionner':
            return { ...etat, selection: action.id };
        case 'appareil':
            return { ...etat, appareil: action.appareil };
        default:
            return etat;
    }
}

export default function useEditeur() {
    const [etat, envoyer] = useReducer(reducteur, { doc: documentVide(), passe: [], futur: [], modifie: false, selection: null, appareil: 'd' });
    const derniereFusion = useRef({ cle: '', t: 0 });
    const docRef = useRef(etat.doc);
    docRef.current = etat.doc;

    const appliquer = useCallback((fn, options = {}) => {
        const avant = docRef.current;
        const apres = typeof fn === 'function' ? fn(avant) : fn;
        if (!apres || apres === avant) return;
        const maintenant = Date.now();
        const fusion = !!options.fusion && derniereFusion.current.cle === options.fusion && maintenant - derniereFusion.current.t < 800;
        derniereFusion.current = { cle: options.fusion || '', t: maintenant };
        docRef.current = apres;
        envoyer({ type: 'appliquer', doc: apres, fusion, selection: options.selection });
    }, []);

    const actions = useMemo(() => ({
        charger: (doc) => {
            docRef.current = doc;
            envoyer({ type: 'charger', doc });
        },
        appliquer,
        annuler: () => envoyer({ type: 'annuler' }),
        retablir: () => envoyer({ type: 'retablir' }),
        selectionner: (id) => envoyer({ type: 'selectionner', id }),
        setAppareil: (appareil) => envoyer({ type: 'appareil', appareil }),
        enregistre: (doc) => envoyer({ type: 'enregistre', doc }),
        copier: (noeud) => {
            try {
                window.localStorage.setItem(CLE_PP, JSON.stringify(noeud));
            } catch {
                /* stockage indisponible */
            }
        },
        lirePressePapiers: () => {
            try {
                const n = JSON.parse(window.localStorage.getItem(CLE_PP) || 'null');
                return n && n.type ? cloner(n) : null;
            } catch {
                return null;
            }
        },
    }), [appliquer]);

    return { etat, docRef, ...actions, peutAnnuler: etat.passe.length > 0, peutRetablir: etat.futur.length > 0 };
}
