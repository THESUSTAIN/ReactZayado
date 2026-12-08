/**
 * Styles d'un nœud du Page Builder → CSS ciblé (« .zb-{id} »), avec valeurs responsive.
 * Valeur responsive : { d: bureau, t: tablette, m: mobile } (t et m héritent par la cascade CSS).
 * Le même générateur sert au Canvas de l'éditeur et à la vitrine : le rendu est identique.
 * Le CSS personnalisé d'un élément est confiné à cet élément (mot-clé « selector », comme Elementor) ;
 * le backend refuse déjà @import, expression(), javascript: et « < » (marketplace_builder_ext.css_sur).
 */
export const APPAREILS = ['d', 't', 'm'];
export const MEDIA = {
    t: '@media (max-width: 1024px)',
    m: '@media (max-width: 767px)',
};
export const LARGEURS_APERCU = { d: 1280, t: 820, m: 390 };

export const estResponsive = (v) => v && typeof v === 'object' && !Array.isArray(v) && ('d' in v || 't' in v || 'm' in v);

/** Valeur effective pour un appareil (m → t → d). */
export function valeur(v, appareil = 'd') {
    if (!estResponsive(v)) return v;
    if (appareil === 'm') return v.m ?? v.t ?? v.d;
    if (appareil === 't') return v.t ?? v.d;
    return v.d;
}

const vide = (x) => x === undefined || x === null || x === '';
const px = (x) => (vide(x) ? null : typeof x === 'number' || /^-?\d+(\.\d+)?$/.test(String(x)) ? `${x}px` : String(x));
const OMBRES = {
    legere: '0 2px 8px rgba(0,0,0,.08)',
    moyenne: '0 6px 20px rgba(0,0,0,.12)',
    forte: '0 14px 40px rgba(0,0,0,.2)',
};

function cotes(v, propriete) {
    if (!v || typeof v !== 'object') return [];
    const c = ['haut', 'droite', 'bas', 'gauche'];
    if (c.every((k) => vide(v[k]))) return [];
    return c.filter((k) => !vide(v[k])).map((k) => `${propriete}-${{ haut: 'top', droite: 'right', bas: 'bottom', gauche: 'left' }[k]}:${px(v[k])}`);
}

/** Déclarations CSS d'un appareil pour les onglets Style et Avancé. */
function declarations(s, a, type, appareil) {
    const r = (v) => (appareil === 'd' ? (estResponsive(v) ? v.d : v) : estResponsive(v) ? v[appareil] : undefined);
    const out = [];
    const ajouter = (p, v) => {
        if (!vide(v)) out.push(`${p}:${v}`);
    };
    if (appareil === 'd') {
        ajouter('color', s.couleur_texte);
        if (s.fond_type === 'couleur') ajouter('background-color', s.couleur_fond);
        if (s.fond_type === 'degrade' && s.degrade_couleur1 && s.degrade_couleur2) {
            ajouter('background-image', `linear-gradient(${Number(s.degrade_angle ?? 135)}deg, ${s.degrade_couleur1}, ${s.degrade_couleur2})`);
        }
        if (s.fond_type === 'image' && s.image_fond) {
            ajouter('background-image', `url("${String(s.image_fond).replace(/["\\)]/g, '')}")`);
            ajouter('background-size', s.fond_taille || 'cover');
            ajouter('background-position', s.fond_position || 'center');
            ajouter('background-repeat', 'no-repeat');
        }
        ajouter('font-weight', s.police_graisse);
        ajouter('font-family', s.police_famille ? `${s.police_famille}, sans-serif` : '');
        ajouter('text-transform', s.transformation);
        ajouter('letter-spacing', px(s.espacement_lettres));
        if (!vide(s.bordure_largeur) && Number(s.bordure_largeur) > 0) {
            ajouter('border', `${px(s.bordure_largeur)} ${s.bordure_style || 'solid'} ${s.couleur_bordure || '#e5e5e5'}`);
        }
        ajouter('border-radius', px(s.arrondi));
        if (s.ombre && s.ombre !== 'aucune') ajouter('box-shadow', OMBRES[s.ombre] || '');
        if (!vide(s.opacite) && Number(s.opacite) < 1) ajouter('opacity', Number(s.opacite));
        ajouter('max-width', px(s.largeur_max));
        if (!vide(a.z_index)) ajouter('z-index', Number(a.z_index));
        if (a.position === 'relative') ajouter('position', 'relative');
    }
    ajouter('font-size', px(r(s.police_taille)));
    ajouter('line-height', r(s.hauteur_ligne));
    ajouter('text-align', r(s.alignement));
    ajouter('min-height', px(r(s.hauteur_min)));
    out.push(...cotes(r(a.marge), 'margin'), ...cotes(r(a.padding), 'padding'));
    if (!vide(r(a.ordre))) ajouter('order', Number(r(a.ordre)));
    // Largeur : colonne (flex-basis) ou widget (width).
    const largeur = r(s.largeur);
    if (!vide(largeur)) {
        if (type === 'colonne') {
            out.push(`flex:0 0 ${Number(largeur)}%`, `max-width:${Number(largeur)}%`);
        } else {
            ajouter('width', /%|px|vw|auto/.test(String(largeur)) ? largeur : `${largeur}%`);
        }
    }
    return out;
}

/** Règles propres aux structures (section, conteneur) : disposition flex / grille par appareil. */
function disposition(n, appareil) {
    const c = n.settings?.contenu || {};
    const s = n.settings?.style || {};
    const r = (v) => (appareil === 'd' ? (estResponsive(v) ? v.d : v) : estResponsive(v) ? v[appareil] : undefined);
    const out = [];
    if (n.type === 'section') {
        const gap = r(s.espace_colonnes);
        if (!vide(gap)) out.push(['> .zb-section__inner', `gap:${px(gap)}`]);
        if (appareil === 'd' && s.alignement_vertical) out.push(['> .zb-section__inner', `align-items:${s.alignement_vertical}`]);
        if (appareil === 'd' && !vide(s.largeur_contenu_px)) out.push(['> .zb-section__inner', `max-width:${px(s.largeur_contenu_px)}`]);
        const sens = r(s.empiler);
        if (sens === true) out.push(['> .zb-section__inner', 'flex-direction:column'], ['> .zb-section__inner > .zb-colonne', 'flex:1 1 auto;max-width:100%;width:100%']);
    }
    if (n.type === 'colonne' && appareil === 'd' && s.alignement_vertical) {
        out.push(['', `justify-content:${s.alignement_vertical}`]);
    }
    if (n.type === 'conteneur') {
        const mode = c.mode || 'flex';
        const gap = r(c.espace);
        if (mode === 'grille') {
            const cols = r(c.colonnes_grille);
            if (appareil === 'd' || !vide(cols)) out.push(['', `display:grid;grid-template-columns:repeat(${Number(cols || 3)}, minmax(0, 1fr))`]);
        } else {
            const dir = r(c.direction);
            const just = r(c.justification);
            const ali = r(c.alignement_items);
            const decl = [];
            if (appareil === 'd') decl.push('display:flex', `flex-wrap:${c.retour === false ? 'nowrap' : 'wrap'}`);
            if (!vide(dir)) decl.push(`flex-direction:${dir}`);
            if (!vide(just)) decl.push(`justify-content:${just}`);
            if (!vide(ali)) decl.push(`align-items:${ali}`);
            if (decl.length) out.push(['', decl.join(';')]);
        }
        if (!vide(gap)) out.push(['', `gap:${px(gap)}`]);
    }
    return out;
}

/** CSS personnalisé confiné à l'élément : « selector » = l'élément ; une règle sans « selector » y est préfixée. */
export function confinerCss(css, sel) {
    const source = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
    if (!source.trim()) return '';
    const prefixer = (selecteurs) =>
        selecteurs
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .map((x) => (x.includes('selector') ? x.replace(/selector/g, sel) : `${sel} ${x}`))
            .join(',');
    let out = '';
    let i = 0;
    const lireBloc = (debut) => {
        let prof = 0;
        for (let j = debut; j < source.length; j += 1) {
            if (source[j] === '{') prof += 1;
            if (source[j] === '}') {
                prof -= 1;
                if (prof === 0) return j;
            }
        }
        return source.length - 1;
    };
    while (i < source.length) {
        const ouvre = source.indexOf('{', i);
        if (ouvre < 0) break;
        const tete = source.slice(i, ouvre).trim();
        const ferme = lireBloc(ouvre);
        const corps = source.slice(ouvre + 1, ferme);
        if (tete.startsWith('@media') || tete.startsWith('@supports')) {
            out += `${tete}{${confinerCss(corps, sel)}}`;
        } else if (tete.startsWith('@keyframes')) {
            out += `${tete}{${corps}}`;
        } else if (tete && !tete.startsWith('@')) {
            out += `${prefixer(tete)}{${corps}}`;
        }
        i = ferme + 1;
    }
    return out;
}

/** CSS complet d'un nœud. options.edition : éléments masqués restent visibles (atténués) dans l'éditeur. */
export function cssNoeud(n, options = {}) {
    const sel = `.zb-${n.id}`;
    const s = n.settings?.style || {};
    const a = n.settings?.avance || {};
    let css = '';
    APPAREILS.forEach((ap) => {
        const regles = [];
        const decl = declarations(s, a, n.type, ap);
        if (decl.length) regles.push(`${sel}{${decl.join(';')}}`);
        disposition(n, ap).forEach(([suffixe, d]) => regles.push(`${sel}${suffixe ? ` ${suffixe}` : ''}{${d}}`));
        if (!regles.length) return;
        css += ap === 'd' ? regles.join('') : `${MEDIA[ap]}{${regles.join('')}}`;
    });
    const masque = options.edition ? 'opacity:.35;outline:1px dashed #999' : 'display:none!important';
    if (a.masquer_d) css += `@media (min-width: 1025px){${sel}{${masque}}}`;
    if (a.masquer_t) css += `@media (min-width: 768px) and (max-width: 1024px){${sel}{${masque}}}`;
    if (a.masquer_m) css += `@media (max-width: 767px){${sel}{${masque}}}`;
    if (a.css) css += confinerCss(a.css, sel);
    if (n.settings?.contenu?.css) css += confinerCss(n.settings.contenu.css, sel);
    return css;
}

export function cssDocument(doc, options = {}) {
    let css = '';
    const aller = (liste) =>
        (liste || []).forEach((n) => {
            css += cssNoeud(n, options);
            aller(n.children);
        });
    aller(doc?.sections);
    const p = doc?.settings || {};
    if (p.couleur_fond) css += `.zb-page{background-color:${p.couleur_fond}}`;
    if (p.css) css += confinerCss(p.css, '.zb-page');
    return css;
}
