'use client';
/** Widgets de base du Page Builder : titres, textes, images, vidéos, boutons, icônes, galeries, listes, badges,
 * espaceurs, séparateurs et HTML personnalisé (assaini). Rendu identique dans le Canvas et sur la vitrine. */
import React from 'react';
import Link from 'next/link';
import ContenuCms from '~/zayado/ContenuCms';
import { valeur } from '../noyau/css';
import { assainirHtml, lecteurVideo, urlSure } from '../noyau/securite';

/** Lien interne (next/link) ou externe ; sans adresse valable, simple conteneur. */
export function Lien({ href, nouvelOnglet, className, children, style, ...reste }) {
    const url = urlSure(href);
    if (!url) return <span className={className} style={style}>{children}</span>;
    const externe = /^(https?:|mailto:|tel:)/i.test(url) || nouvelOnglet;
    if (externe) {
        return (
            <a href={url} className={className} style={style} {...(nouvelOnglet ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...reste}>
                {children}
            </a>
        );
    }
    return (
        <Link href={url} className={className} style={style} {...reste}>
            {children}
        </Link>
    );
}

const BALISES = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'span']);

export function Titre({ c }) {
    const Balise = BALISES.has(c.balise) ? c.balise : 'h2';
    const texte = c.texte ?? 'Votre titre';
    return <Balise className="zb-titre">{c.lien ? <Lien href={c.lien}>{texte}</Lien> : texte}</Balise>;
}

export function Texte({ c }) {
    return <ContenuCms texte={c.texte ?? ''} className="zb-texte zy-contenu-cms" />;
}

export function Image({ c, contexte }) {
    const src = urlSure(c.image);
    if (!src) return contexte?.edition ? <div className="zb-vide"><i className="icon-picture" /> Choisissez une image</div> : null;
    const mobile = urlSure(c.image_mobile);
    const hauteur = valeur(c.hauteur, contexte?.appareil || 'd');
    const img = (
        <picture>
            {mobile ? <source media="(max-width: 767px)" srcSet={mobile} /> : null}
            <img src={src} alt={c.alt || ''} loading="lazy" style={{ objectFit: c.ajustement || 'cover', ...(hauteur ? { height: `${hauteur}px`, width: '100%' } : {}) }} />
        </picture>
    );
    return (
        <figure className="zb-image">
            {c.lien ? <Lien href={c.lien} nouvelOnglet={c.nouvel_onglet}>{img}</Lien> : img}
            {c.legende ? <figcaption>{c.legende}</figcaption> : null}
        </figure>
    );
}

export function Video({ c, contexte }) {
    const l = lecteurVideo(c.url);
    if (!l) return contexte?.edition ? <div className="zb-vide"><i className="icon-film-play" /> Adresse YouTube, Vimeo ou fichier .mp4</div> : null;
    const ratio = c.ratio || '16/9';
    if (l.type === 'video') {
        return (
            <div className="zb-video" style={{ aspectRatio: ratio }}>
                <video src={l.src} controls={c.controles !== false} autoPlay={!!c.lecture_auto} muted={!!c.lecture_auto || !!c.muet} loop={!!c.boucle} playsInline poster={urlSure(c.poster) || undefined} />
            </div>
        );
    }
    const params = new URLSearchParams();
    if (c.lecture_auto) {
        params.set('autoplay', '1');
        params.set('mute', '1');
        params.set('muted', '1');
    }
    if (c.boucle) params.set('loop', '1');
    const q = params.toString();
    return (
        <div className="zb-video" style={{ aspectRatio: ratio }}>
            <iframe src={`${l.src}${q ? `?${q}` : ''}`} title={c.titre || 'Vidéo'} loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
                style={contexte?.edition ? { pointerEvents: 'none' } : undefined} />
        </div>
    );
}

export function Bouton({ c, n }) {
    const s = n?.settings?.style || {};
    const style = {
        ...(s.couleur_bouton ? { backgroundColor: s.couleur_bouton, borderColor: s.couleur_bouton } : {}),
        ...(s.couleur_texte_bouton ? { color: s.couleur_texte_bouton } : {}),
        ...(s.arrondi_bouton !== undefined && s.arrondi_bouton !== '' ? { borderRadius: `${s.arrondi_bouton}px` } : {}),
    };
    const classes = ['ps-btn', 'zb-bouton', `zb-bouton--${c.variante || 'primaire'}`, c.taille ? `zb-bouton--${c.taille}` : '', c.pleine_largeur ? 'ps-btn--fullwidth' : ''].join(' ');
    return (
        <div className="zb-bouton-wrap">
            <Lien href={c.lien || '#'} nouvelOnglet={c.nouvel_onglet} className={classes} style={style}>
                {c.icone && c.position_icone !== 'apres' ? <i className={c.icone} /> : null}
                <span>{c.texte ?? 'Cliquez ici'}</span>
                {c.icone && c.position_icone === 'apres' ? <i className={c.icone} /> : null}
            </Lien>
        </div>
    );
}

export function Icone({ c }) {
    const i = <i className={`zb-icone__glyphe ${c.icone || 'icon-star'}`} style={{ fontSize: c.taille ? `${c.taille}px` : undefined, color: c.couleur || undefined }} aria-hidden="true" />;
    return (
        <div className="zb-icone">
            {c.lien ? <Lien href={c.lien}>{i}</Lien> : i}
            {c.titre ? <strong className="zb-icone__titre">{c.titre}</strong> : null}
            {c.texte ? <p className="zb-icone__texte">{c.texte}</p> : null}
        </div>
    );
}

export function Galerie({ c, contexte }) {
    const images = (c.images || []).filter((x) => urlSure(x?.image));
    if (!images.length) return contexte?.edition ? <div className="zb-vide"><i className="icon-pictures" /> Ajoutez des images à la galerie</div> : null;
    const colonnes = valeur(c.colonnes, contexte?.appareil || 'd') || 3;
    return (
        <div className="zb-galerie" style={{ gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))`, gap: `${c.espace ?? 10}px` }}>
            {images.map((x, i) => (
                <figure key={i} style={{ aspectRatio: c.ratio || '1/1' }}>
                    {x.lien ? (
                        <Lien href={x.lien}><img src={urlSure(x.image)} alt={x.alt || ''} loading="lazy" /></Lien>
                    ) : (
                        <a href={urlSure(x.image)} target="_blank" rel="noopener noreferrer"><img src={urlSure(x.image)} alt={x.alt || ''} loading="lazy" /></a>
                    )}
                    {x.legende ? <figcaption>{x.legende}</figcaption> : null}
                </figure>
            ))}
        </div>
    );
}

export function Liste({ c }) {
    const items = c.elements || [];
    return (
        <ul className={`zb-liste zb-liste--${c.disposition || 'verticale'}`}>
            {items.map((x, i) => (
                <li key={i}>
                    <i className={x.icone || c.icone_defaut || 'icon-check'} aria-hidden="true" style={c.couleur_icone ? { color: c.couleur_icone } : undefined} />
                    {x.lien ? <Lien href={x.lien}>{x.texte}</Lien> : <span>{x.texte}</span>}
                </li>
            ))}
        </ul>
    );
}

export function Badge({ c }) {
    const style = { ...(c.couleur ? { backgroundColor: c.couleur } : {}), ...(c.couleur_texte_badge ? { color: c.couleur_texte_badge } : {}) };
    const b = <span className="zb-badge" style={style}>{c.texte ?? 'Nouveau'}</span>;
    return c.lien ? <Lien href={c.lien}>{b}</Lien> : b;
}

export function Espaceur({ c, contexte }) {
    const h = valeur(c.hauteur, contexte?.appareil || 'd');
    return <div className="zb-espaceur" style={{ height: `${h ?? 40}px` }} aria-hidden="true" />;
}

export function Separateur({ c }) {
    return (
        <div className="zb-separateur" style={{ justifyContent: { gauche: 'flex-start', centre: 'center', droite: 'flex-end' }[c.alignement || 'centre'], padding: `${c.espace ?? 15}px 0` }}>
            <hr style={{ width: `${c.largeur ?? 100}%`, borderTop: `${c.epaisseur ?? 1}px ${c.style_trait || 'solid'} ${c.couleur || '#e5e5e5'}` }} />
        </div>
    );
}

export function HtmlPerso({ c, contexte }) {
    if (!c.html) return contexte?.edition ? <div className="zb-vide"><i className="icon-code" /> HTML personnalisé (assaini : ni script ni iframe)</div> : null;
    // eslint-disable-next-line react/no-danger
    return <div className="zb-html" dangerouslySetInnerHTML={{ __html: assainirHtml(c.html) }} />;
}
