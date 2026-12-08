'use client';
/** Widgets de navigation : section Hero, menu, barre de recherche, fil d'Ariane, inscription aux nouveautés, atouts. */
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import BreadCrumb from '~/components/elements/BreadCrumb';
import Newletters from '~/components/partials/commons/Newletters';
import { urlSure } from '../noyau/securite';
import { Lien } from './base';

function Recherche({ placeholder, texteBouton, cible = '/search', edition }) {
    const router = useRouter();
    const [mot, setMot] = useState('');
    const envoyer = (e) => {
        e.preventDefault();
        if (edition) return;
        const base = urlSure(cible) && cible.startsWith('/') ? cible : '/search';
        router.push(mot.trim() ? `${base}?keyword=${encodeURIComponent(mot.trim())}` : '/shop');
    };
    return (
        <form className="zy-hero__recherche zb-recherche" onSubmit={envoyer} role="search">
            <input type="search" value={mot} onChange={(e) => setMot(e.target.value)} placeholder={placeholder || 'Que recherchez-vous ?'} aria-label="Rechercher" />
            <button type="submit" className="ps-btn">{texteBouton || 'Rechercher'}</button>
        </form>
    );
}

export function Hero({ c, contexte }) {
    const liens = (c.liens || []).filter((l) => l.texte && urlSure(l.lien));
    return (
        <section className={`zy-hero zb-hero zb-hero--${c.alignement_hero || 'gauche'}`}>
            <div className="zy-hero__contenu">
                {c.surtitre ? <p className="zy-hero__surtitre">{c.surtitre}</p> : null}
                {c.titre ? <h1>{c.titre}</h1> : null}
                {c.texte ? <p className="zy-hero__texte">{c.texte}</p> : null}
                {c.recherche !== false ? <Recherche placeholder={c.placeholder} texteBouton={c.texte_bouton} edition={contexte?.edition} /> : null}
                {c.bouton_texte && c.bouton_lien ? <Lien href={c.bouton_lien} className="ps-btn zb-hero__bouton">{c.bouton_texte}</Lien> : null}
                {liens.length ? <div className="zy-hero__liens">{liens.map((l, i) => <Lien key={i} href={l.lien}>{l.texte}</Lien>)}</div> : null}
            </div>
        </section>
    );
}

export function Menu({ c, contexte }) {
    const items = (c.elements || []).filter((x) => x.texte);
    if (!items.length) return contexte?.edition ? <div className="zb-vide"><i className="icon-menu" /> Ajoutez des liens au menu.</div> : null;
    return (
        <nav className={`zb-menu zb-menu--${c.disposition || 'horizontale'}`} aria-label={c.libelle || 'Menu'}>
            <ul>
                {items.map((x, i) => (
                    <li key={i}>
                        <Lien href={x.lien} nouvelOnglet={x.nouvel_onglet}>
                            {x.icone ? <i className={x.icone} aria-hidden="true" /> : null}
                            {x.texte}
                        </Lien>
                    </li>
                ))}
            </ul>
        </nav>
    );
}

export function BarreRecherche({ c, contexte }) {
    return <div className="zb-barre-recherche"><Recherche placeholder={c.placeholder} texteBouton={c.texte_bouton} cible={c.cible} edition={contexte?.edition} /></div>;
}

export function FilAriane({ c, contexte }) {
    const titre = contexte?.page?.titre || contexte?.nomPage || 'Page';
    const elements = c.mode === 'manuel' && (c.elements || []).length
        ? (c.elements || []).map((x) => ({ text: x.texte, url: urlSure(x.lien) || undefined }))
        : [{ text: 'Accueil', url: '/' }, { text: titre }];
    return <div className="zb-fil-ariane"><BreadCrumb breacrumb={elements} layout={c.pleine_largeur ? 'fullwidth' : undefined} /></div>;
}

export function Newsletter() {
    return <div className="zb-newsletter"><Newletters layout="container" /></div>;
}

export function Atouts({ c, contexte }) {
    const items = c.atouts || [];
    if (!items.length) return contexte?.edition ? <div className="zb-vide"><i className="icon-checkmark-circle" /> Ajoutez vos atouts (livraison, paiement…).</div> : null;
    return (
        <div className="ps-site-features zb-atouts">
            <div className="ps-block--site-features">
                {items.map((x, i) => (
                    <div className="ps-block__item" key={i}>
                        <div className="ps-block__left"><i className={x.icone || 'icon-rocket'} /></div>
                        <div className="ps-block__right">
                            <h4>{x.titre}</h4>
                            {x.texte ? <p>{x.texte}</p> : null}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
