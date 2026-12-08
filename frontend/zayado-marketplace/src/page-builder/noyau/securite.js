/**
 * Défense en profondeur côté navigateur : le backend assainit déjà le HTML enregistré (marketplace_builder_ext.html_sur).
 * Ici, le Canvas assainit aussi le HTML saisi AVANT l'enregistrement (même liste blanche : pas de script, pas de on*,
 * pas d'iframe, adresses http(s) / « / » / « # » / mailto: / tel: seulement).
 */
const BALISES = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'span', 'div', 'section', 'article', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'a', 'img', 'blockquote', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'hr', 'small', 'sup', 'sub', 'code', 'pre', 'mark', 'dl', 'dt', 'dd', 'picture', 'abbr', 'address', 'time', 'header', 'footer', 'nav', 'aside']);
const ATTRIBUTS = new Set(['class', 'id', 'style', 'href', 'src', 'alt', 'title', 'target', 'rel', 'width', 'height', 'colspan', 'rowspan', 'role', 'loading', 'datetime', 'lang', 'dir']);
const CSS_INTERDIT = /(expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding|@import|@charset|<|\\[0-9a-f])/i;

export function urlSure(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    if ((s.startsWith('/') && !s.startsWith('//')) || s.startsWith('#')) return s;
    if (/^https?:\/\/[^\s<>"']+$/i.test(s) || /^(mailto|tel):[^\s<>"']+$/i.test(s)) return s;
    return '';
}

export const cssSur = (css) => (CSS_INTERDIT.test(String(css || '')) ? '' : String(css || ''));

export function assainirHtml(brut) {
    if (typeof window === 'undefined' || typeof window.DOMParser === 'undefined') return String(brut || '');
    const doc = new window.DOMParser().parseFromString(`<div>${String(brut || '')}</div>`, 'text/html');
    const nettoyer = (el) => {
        [...el.childNodes].forEach((x) => {
            if (x.nodeType === 8) return x.remove();
            if (x.nodeType !== 1) return undefined;
            const tag = x.tagName.toLowerCase();
            if (!BALISES.has(tag)) {
                if (['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'form', 'textarea', 'select', 'button'].includes(tag)) return x.remove();
                nettoyer(x);
                x.replaceWith(...x.childNodes);
                return undefined;
            }
            [...x.attributes].forEach((a) => {
                const nom = a.name.toLowerCase();
                if (nom.startsWith('on') || (!ATTRIBUTS.has(nom) && !nom.startsWith('aria-') && !nom.startsWith('data-'))) return x.removeAttribute(a.name);
                if ((nom === 'href' || nom === 'src') && !urlSure(a.value)) return x.removeAttribute(a.name);
                if (nom === 'style' && !cssSur(a.value)) return x.removeAttribute(a.name);
                if (nom === 'target' && a.value !== '_blank') return x.removeAttribute(a.name);
                return undefined;
            });
            if (tag === 'a' && x.getAttribute('target') === '_blank') x.setAttribute('rel', 'noopener noreferrer');
            nettoyer(x);
            return undefined;
        });
    };
    const racine = doc.body.firstChild;
    nettoyer(racine);
    return racine.innerHTML;
}

/** Adresse d'une vidéo → lecteur intégré sûr (YouTube sans cookie, Vimeo) ou fichier vidéo direct. */
export function lecteurVideo(url) {
    const s = String(url || '').trim();
    let m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
    if (m) return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${m[1]}` };
    m = s.match(/vimeo\.com\/(?:video\/)?(\d{5,12})/);
    if (m) return { type: 'iframe', src: `https://player.vimeo.com/video/${m[1]}` };
    if (/^(https?:\/\/|\/(?!\/))[^\s<>"']+\.(mp4|webm|ogg)(\?[^\s<>"']*)?$/i.test(s)) return { type: 'video', src: s };
    return null;
}
