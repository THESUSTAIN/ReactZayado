/**
 * Affichage du contenu rédigé dans le CMS (articles, pages) — sans HTML injecté.
 * Balisage simple, une ligne vide sépare les blocs :
 *   ## Titre      ### Sous-titre      - élément de liste      > citation
 *   ![texte alternatif](https://…/image.jpg)   (seule sur sa ligne : image)
 *   [texte du lien](https://… ou /chemin)       **gras**       *italique*
 * Les adresses autres que http(s):// ou « /chemin » sont ignorées (affichées en texte).
 */
import React from 'react';

export const AIDE_BALISAGE =
    '## Titre · ### Sous-titre · - liste · > citation · **gras** · *italique* · [lien](https://…) · ![image](https://…) seule sur sa ligne. Une ligne vide sépare les paragraphes.';

function urlSure(u) {
    const s = String(u || '');
    return /^https?:\/\/[^\s<>"']+$/i.test(s) || /^\/(?!\/)[^\s<>"']*$/.test(s) ? s : '';
}

function enLigne(texte, cle) {
    // Liens, gras, italique : découpage successif, chaque morceau reste du texte React (échappé).
    const morceaux = [];
    const re = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
    let dernier = 0;
    let m;
    let i = 0;
    while ((m = re.exec(texte))) {
        if (m.index > dernier) morceaux.push(texte.slice(dernier, m.index));
        if (m[1] !== undefined) {
            const url = urlSure(m[2]);
            const externe = /^https?:/i.test(url);
            morceaux.push(
                url ? (
                    <a key={`${cle}-${i++}`} href={url} {...(externe ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}>
                        {m[1]}
                    </a>
                ) : (
                    m[0]
                ),
            );
        } else if (m[3] !== undefined) {
            morceaux.push(<strong key={`${cle}-${i++}`}>{m[3]}</strong>);
        } else {
            morceaux.push(<em key={`${cle}-${i++}`}>{m[4]}</em>);
        }
        dernier = re.lastIndex;
    }
    if (dernier < texte.length) morceaux.push(texte.slice(dernier));
    return morceaux;
}

export function blocs(texte) {
    const lignes = String(texte || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let para = [];
    let liste = null;
    const finirPara = () => {
        if (para.length) out.push({ type: 'p', texte: para.join(' ') });
        para = [];
    };
    const finirListe = () => {
        if (liste) out.push({ type: 'ul', items: liste });
        liste = null;
    };
    for (const brute of lignes) {
        const l = brute.trim();
        if (!l) {
            finirPara();
            finirListe();
            continue;
        }
        const img = l.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
        if (img) {
            finirPara();
            finirListe();
            out.push({ type: 'img', alt: img[1], src: img[2] });
        } else if (/^###\s+/.test(l)) {
            finirPara();
            finirListe();
            out.push({ type: 'h3', texte: l.replace(/^###\s+/, '') });
        } else if (/^##\s+/.test(l)) {
            finirPara();
            finirListe();
            out.push({ type: 'h2', texte: l.replace(/^##\s+/, '') });
        } else if (/^[-*]\s+/.test(l)) {
            finirPara();
            liste = liste || [];
            liste.push(l.replace(/^[-*]\s+/, ''));
        } else if (/^>\s?/.test(l)) {
            finirPara();
            finirListe();
            out.push({ type: 'quote', texte: l.replace(/^>\s?/, '') });
        } else {
            finirListe();
            para.push(l);
        }
    }
    finirPara();
    finirListe();
    return out;
}

export default function ContenuCms({ texte, className = 'zy-contenu-cms' }) {
    return (
        <div className={className} data-testid="contenu-cms">
            {blocs(texte).map((b, i) => {
                const k = `b${i}`;
                if (b.type === 'h2') return <h2 key={k}>{enLigne(b.texte, k)}</h2>;
                if (b.type === 'h3') return <h3 key={k}>{enLigne(b.texte, k)}</h3>;
                if (b.type === 'quote') return <blockquote key={k}>{enLigne(b.texte, k)}</blockquote>;
                if (b.type === 'ul')
                    return (
                        <ul key={k}>
                            {b.items.map((it, j) => (
                                <li key={j}>{enLigne(it, `${k}-${j}`)}</li>
                            ))}
                        </ul>
                    );
                if (b.type === 'img') {
                    const src = urlSure(b.src);
                    return src ? (
                        <figure key={k}>
                            <img src={src} alt={b.alt} loading="lazy" />
                            {b.alt ? <figcaption>{b.alt}</figcaption> : null}
                        </figure>
                    ) : null;
                }
                return <p key={k}>{enLigne(b.texte, k)}</p>;
            })}
        </div>
    );
}
