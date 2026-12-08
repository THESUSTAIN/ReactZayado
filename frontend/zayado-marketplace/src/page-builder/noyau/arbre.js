/**
 * Arbre d'une mise en page du Page Builder : opérations pures (aucune mutation) sur le document JSON.
 *   document = { schema: 1, settings: {}, sections: [noeud…] }
 *   noeud    = { id, type, settings: {}, children?: [noeud…] }
 * Imbrication permise (vérifiée aussi par le backend, marketplace_builder_ext.ENFANTS_PERMIS) :
 *   racine › section › colonne › (widget | conteneur › widget)
 */
export const SCHEMA = 1;
export const RACINE = '__racine__';
export const STRUCTURE = new Set(['section', 'colonne', 'conteneur']);

export function nouvelId(prefixe = 'el') {
    const alea = Math.random().toString(36).slice(2, 8);
    return `${prefixe}-${Date.now().toString(36).slice(-4)}${alea}`;
}

export const documentVide = () => ({ schema: SCHEMA, settings: {}, sections: [] });

/** Type de nœud → types d'enfants permis. Les widgets n'ont pas d'enfants. */
export function peutContenir(typeParent, typeEnfant) {
    if (typeParent === RACINE) return typeEnfant === 'section';
    if (typeParent === 'section') return typeEnfant === 'colonne';
    if (typeParent === 'colonne') return !['section', 'colonne'].includes(typeEnfant);
    if (typeParent === 'conteneur') return !STRUCTURE.has(typeEnfant);
    return false;
}

const enfants = (doc, parentId) => (parentId === RACINE ? doc.sections : trouver(doc, parentId)?.children || []);

export function parcourir(doc, visite) {
    const aller = (liste, parent, profondeur) =>
        liste.forEach((n, i) => {
            visite(n, parent, i, profondeur);
            if (n.children) aller(n.children, n, profondeur + 1);
        });
    aller(doc.sections || [], null, 0);
}

export function trouver(doc, id) {
    let res = null;
    parcourir(doc, (n) => {
        if (n.id === id) res = n;
    });
    return res;
}

/** { parentId, index, parentType } du nœud, ou null. */
export function position(doc, id) {
    let res = null;
    parcourir(doc, (n, parent, index) => {
        if (n.id === id) res = { parentId: parent ? parent.id : RACINE, parentType: parent ? parent.type : RACINE, index };
    });
    return res;
}

/** Chemin des ancêtres (de la section au nœud inclus). */
export function chemin(doc, id) {
    const out = [];
    const aller = (liste, pile) => {
        for (const n of liste) {
            const p = [...pile, n];
            if (n.id === id) {
                out.push(...p);
                return true;
            }
            if (n.children && aller(n.children, p)) return true;
        }
        return false;
    };
    aller(doc.sections || [], []);
    return out;
}

function remplacerEnfants(doc, parentId, fn) {
    if (parentId === RACINE) return { ...doc, sections: fn(doc.sections || []) };
    const maj = (liste) =>
        liste.map((n) => {
            if (n.id === parentId) return { ...n, children: fn(n.children || []) };
            return n.children ? { ...n, children: maj(n.children) } : n;
        });
    return { ...doc, sections: maj(doc.sections || []) };
}

export function majNoeud(doc, id, fn) {
    const maj = (liste) =>
        liste.map((n) => {
            if (n.id === id) return fn(n);
            return n.children ? { ...n, children: maj(n.children) } : n;
        });
    return { ...doc, sections: maj(doc.sections || []) };
}

export function majReglages(doc, id, onglet, cle, valeur) {
    return majNoeud(doc, id, (n) => {
        const settings = { ...(n.settings || {}) };
        settings[onglet] = { ...(settings[onglet] || {}), [cle]: valeur };
        if (valeur === undefined) delete settings[onglet][cle];
        return { ...n, settings };
    });
}

export function inserer(doc, parentId, index, noeud) {
    return remplacerEnfants(doc, parentId, (liste) => {
        const l = [...liste];
        l.splice(Math.max(0, Math.min(index, l.length)), 0, noeud);
        return l;
    });
}

export function retirer(doc, id) {
    const pos = position(doc, id);
    if (!pos) return doc;
    return remplacerEnfants(doc, pos.parentId, (liste) => liste.filter((n) => n.id !== id));
}

/** Copie profonde avec de nouveaux identifiants (dupliquer, coller, insérer un modèle). */
export function cloner(noeud) {
    const c = { ...noeud, id: nouvelId(noeud.type === 'section' ? 'sec' : noeud.type === 'colonne' ? 'col' : 'w'), settings: JSON.parse(JSON.stringify(noeud.settings || {})) };
    if (noeud.children) c.children = noeud.children.map(cloner);
    return c;
}

export function dupliquer(doc, id) {
    const pos = position(doc, id);
    const n = trouver(doc, id);
    if (!pos || !n) return { doc, id: null };
    const copie = cloner(n);
    return { doc: inserer(doc, pos.parentId, pos.index + 1, copie), id: copie.id };
}

/** Déplace un nœud existant vers (parentId, index). index = position voulue AVANT retrait. */
export function deplacer(doc, id, parentId, index) {
    const pos = position(doc, id);
    const n = trouver(doc, id);
    if (!pos || !n) return doc;
    if (parentId === id || chemin(doc, parentId).some((a) => a.id === id)) return doc; // dans lui-même
    let cible = index;
    if (pos.parentId === parentId && pos.index < index) cible -= 1;
    return inserer(retirer(doc, id), parentId, cible, n);
}

export function monterDescendre(doc, id, sens) {
    const pos = position(doc, id);
    if (!pos) return doc;
    const freres = enfants(doc, pos.parentId);
    const cible = pos.index + sens;
    if (cible < 0 || cible >= freres.length) return doc;
    return deplacer(doc, id, pos.parentId, sens > 0 ? cible + 1 : cible);
}

export function compterTypes(doc, type) {
    let n = 0;
    parcourir(doc, (x) => {
        if (x.type === type) n += 1;
    });
    return n;
}

export function contientSysteme(noeud) {
    if (!noeud) return false;
    if (String(noeud.type).startsWith('systeme-')) return true;
    return (noeud.children || []).some(contientSysteme);
}

/** Nouvelle section de n colonnes (largeurs égales), avec éventuellement un widget dans la 1re colonne. */
export function nouvelleSection(colonnes = 1, widget = null, largeurs = null) {
    const cols = Array.from({ length: colonnes }, (_, i) => ({
        id: nouvelId('col'),
        type: 'colonne',
        settings: { style: { largeur: { d: largeurs ? largeurs[i] : Math.round((10000 / colonnes)) / 100 } } },
        children: i === 0 && widget ? [widget] : [],
    }));
    return { id: nouvelId('sec'), type: 'section', settings: {}, children: cols };
}
