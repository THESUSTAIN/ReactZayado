/**
 * Confine la feuille des espaces pro (src/espace-pro/espace-pro.css) à l'élément .zy-pro.
 *  - chaque sélecteur est préfixé par « .zy-pro » ; html, body, :root et :host deviennent .zy-pro lui-même ;
 *  - les blocs @layer sont dépliés : sinon les styles globaux non stratifiés de la vitrine (Martfury)
 *    l'emporteraient toujours sur les utilitaires Tailwind, quelle que soit leur spécificité.
 * Les autres feuilles (SCSS de la vitrine) ne sont pas touchées.
 */
const RACINE = '.zy-pro';
const RACINES = new Set(['html', 'body', ':root', ':host']);

function prefixer(selecteur) {
    const s = selecteur.trim();
    if (!s || s.startsWith(RACINE)) return s;
    const [tete, ...reste] = s.split(/(\s+|\s*[>+~]\s*)/);
    if (RACINES.has(tete)) return [RACINE, ...reste].join('');
    if (/^(html|body|:root|:host)[.:[]/.test(tete)) return `${RACINE}${tete.replace(/^(html|body|:root|:host)/, '')}${reste.join('')}`;
    return `${RACINE} ${s}`;
}

module.exports = () => ({
    postcssPlugin: 'portee-zy-pro',
    OnceExit(root) {
        const fichier = (root.source && root.source.input && root.source.input.file) || '';
        if (!/espace-pro[\/]espace-pro\.css$/.test(fichier)) return;
        // 1. Déplier les couches (les déclarations « @layer a, b; » sans bloc disparaissent).
        let deplie = true;
        while (deplie) {
            deplie = false;
            root.walkAtRules('layer', (at) => {
                if (at.nodes) at.replaceWith(at.nodes);
                else at.remove();
                deplie = true;
            });
        }
        // 2. Préfixer les sélecteurs (sauf dans @keyframes).
        root.walkRules((regle) => {
            const parent = regle.parent;
            if (parent && parent.type === 'atrule' && /keyframes$/i.test(parent.name)) return;
            regle.selectors = [...new Set(regle.selectors.map(prefixer))];
        });
    },
});
module.exports.postcss = true;
