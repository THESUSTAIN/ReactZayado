'use client';
/**
 * Widgets Marketplace et commerciaux : bannières, sliders, rayons, produits, services, articles, boutiques, marques,
 * témoignages, comptes à rebours, offres spéciales et ventes flash. Les cartes reprennent les composants Martfury
 * déjà branchés sur l'API Zayado (Product, SimpleProduct, HorizontalProduct, WideProduct, StoreDefault…).
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Slider from 'react-slick';
import Product from '~/components/elements/products/Product';
import SimpleProduct from '~/components/elements/products/SimpleProduct';
import HorizontalProduct from '~/components/elements/products/HorizontalProduct';
import WideProduct from '~/components/elements/products/WideProduct';
import SkeletonProduct from '~/components/elements/skeletons/SkeletonProduct';
import CountDownSimple from '~/components/elements/CountDownSimple';
import StoreDefault from '~/components/elements/stores/StoreDefault';
import NextArrow from '~/components/elements/carousel/NextArrow';
import PrevArrow from '~/components/elements/carousel/PrevArrow';
import { pluriel } from '~/zayado/format';
import { adresseArticle } from '~/zayado/cms/adresses';
import { valeur } from '../noyau/css';
import { urlSure } from '../noyau/securite';
import { Lien } from './base';
import { useArticles, useBannieres, useBoutiques, useProduits, useRayons } from './donnees';

export const CARTES_PRODUIT = [
    { value: 'standard', label: 'Standard (Martfury Default)' },
    { value: 'simple', label: 'Simple (Martfury Simple)' },
    { value: 'horizontal', label: 'Horizontale (Martfury Horizontal)' },
    { value: 'large', label: 'Large (Martfury Wide)' },
];
const CARTES = { standard: Product, simple: SimpleProduct, horizontal: HorizontalProduct, large: WideProduct };

const fleches = { nextArrow: <NextArrow />, prevArrow: <PrevArrow /> };

function colonnesCss(c, appareil, defaut = 4) {
    const n = Number(valeur(c.colonnes, appareil)) || (appareil === 'm' ? 2 : appareil === 't' ? Math.min(3, defaut) : defaut);
    return { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
}

/** En-tête commun : titre, lien « Tout voir », bascule Grille / Liste (affichage « au choix du visiteur »). */
function EnTeteListe({ c, vue, setVue }) {
    if (!c.titre && !c.lien_tout && c.affichage !== 'commutable') return null;
    return (
        <div className="ps-section__header zb-liste-entete">
            {c.titre ? <h3>{c.titre}</h3> : <span />}
            <div className="zb-liste-entete__actions">
                {c.affichage === 'commutable' ? (
                    <div className="zb-bascule" role="group" aria-label="Affichage">
                        <button type="button" className={vue === 'grille' ? 'actif' : ''} onClick={() => setVue('grille')} aria-label="Grille"><i className="icon-grid" /></button>
                        <button type="button" className={vue === 'liste' ? 'actif' : ''} onClick={() => setVue('liste')} aria-label="Liste"><i className="icon-list4" /></button>
                    </div>
                ) : null}
                {c.lien_tout ? <ul className="ps-section__links"><li><Lien href={c.lien_tout}>Tout voir</Lien></li></ul> : null}
            </div>
        </div>
    );
}

function Pagination({ c, page, pages, setPage, chargement }) {
    if (!c.chargement || pages <= 1) return null;
    if (c.chargement === 'voir-plus') {
        return page < pages ? (
            <div className="zb-voir-plus">
                <button type="button" className="ps-btn ps-btn--outline" onClick={() => setPage(page + 1)} disabled={chargement}>
                    {chargement ? 'Chargement…' : 'Voir plus'}
                </button>
            </div>
        ) : null;
    }
    return (
        <div className="zb-pagination">
            <button type="button" className="ps-btn ps-btn--outline" disabled={page <= 1 || chargement} onClick={() => setPage(page - 1)}>Précédent</button>
            <span>{page} / {pages}</span>
            <button type="button" className="ps-btn" disabled={page >= pages || chargement} onClick={() => setPage(page + 1)}>Suivant</button>
        </div>
    );
}

function useVue(c) {
    const [vue, setVue] = useState(c.affichage === 'liste' ? 'liste' : 'grille');
    useEffect(() => setVue(c.affichage === 'liste' ? 'liste' : 'grille'), [c.affichage]);
    return [c.affichage === 'carrousel' ? 'carrousel' : vue, setVue];
}

function Carrousel({ items, rendu, c, appareil }) {
    const n = Number(valeur(c.colonnes, appareil)) || 4;
    return (
        <Slider dots={false} arrows infinite={items.length > n} speed={600} slidesToShow={Math.min(n, Math.max(1, items.length))} slidesToScroll={1}
            autoplay={!!c.defilement_auto} autoplaySpeed={Number(c.delai) || 5000} {...fleches} className="ps-carousel outside zb-carrousel"
            responsive={[{ breakpoint: 1024, settings: { slidesToShow: Math.min(3, n) } }, { breakpoint: 767, settings: { slidesToShow: Math.min(2, n) } }]}>
            {items.map((x, i) => <div className="ps-carousel-item" key={x.id || x.slug || i}>{rendu(x)}</div>)}
        </Slider>
    );
}

// ─────────────── Produits et services ───────────────
export function Produits({ c, contexte, type = '' }) {
    const appareil = contexte?.appareil || 'd';
    const [page, setPage] = useState(1);
    const [vue, setVue] = useVue(c);
    const cumul = c.chargement === 'voir-plus';
    const { items, pages, chargement, erreur } = useProduits({
        source: c.source || 'recents', nombre: c.nombre || 8, page, rayon: c.rayon, boutique: c.boutique, ids: c.produits, type, cumul,
    });
    useEffect(() => setPage(1), [c.source, c.nombre, c.rayon, c.boutique, c.chargement]);
    const Carte = CARTES[c.modele] || Product;
    if (!chargement && !items.length) {
        if (!contexte?.edition) return null;
        return <div className="zb-vide"><i className="icon-cart" /> {erreur || (c.source === 'favoris' ? 'Aucun favori pour ce visiteur.' : 'Aucune fiche en ligne pour cette source.')}</div>;
    }
    return (
        <div className="ps-product-list zb-produits">
            <EnTeteListe c={c} vue={vue} setVue={setVue} />
            {chargement && !items.length ? (
                <div className="zb-grille" style={colonnesCss(c, appareil)}>
                    {Array.from({ length: Math.min(Number(c.nombre) || 4, 6) }, (_, i) => <SkeletonProduct key={i} />)}
                </div>
            ) : vue === 'carrousel' ? (
                <Carrousel items={items} c={c} appareil={appareil} rendu={(p) => <Carte product={p} />} />
            ) : vue === 'liste' ? (
                <div className="zb-liste-elements">{items.map((p) => <WideProduct key={p.id} product={p} />)}</div>
            ) : (
                <div className="zb-grille" style={colonnesCss(c, appareil)}>{items.map((p) => <Carte key={p.id} product={p} />)}</div>
            )}
            <Pagination c={c} page={page} pages={pages} setPage={setPage} chargement={chargement} />
        </div>
    );
}

export const Services = (props) => <Produits {...props} type="service" />;

// ─────────────── Rayons (catégories) ───────────────
export function Categories({ c, contexte }) {
    const rayons = useRayons();
    const appareil = contexte?.appareil || 'd';
    const liste = useMemo(() => {
        let l = (rayons || []).filter((r) => (c.sous_rayons ? true : !r.parent));
        if (c.selection?.length) l = c.selection.map((s) => l.find((r) => r.slug === s)).filter(Boolean);
        return l.slice(0, Number(c.nombre) || 12);
    }, [rayons, c.selection, c.nombre, c.sous_rayons]);
    if (rayons && !liste.length) return contexte?.edition ? <div className="zb-vide"><i className="icon-grid" /> Aucun rayon avec des fiches en ligne.</div> : null;
    const carte = (r) => (
        <Link href={`/category/${r.slug}`} className={`zy-rayon zb-rayon zb-rayon--${c.modele || 'initiale'}`} key={r.slug}>
            {c.modele !== 'texte' ? <span className="zy-rayon__initiale" aria-hidden="true">{r.nom.charAt(0)}</span> : null}
            <span className="zy-rayon__nom">{r.nom}</span>
            {c.afficher_nombre !== false ? <span className="zy-rayon__nombre">{pluriel(r.nombre, 'fiche', 'fiches')}</span> : null}
        </Link>
    );
    return (
        <div className="ps-top-categories zb-categories">
            {c.titre ? <h3>{c.titre}</h3> : null}
            {c.affichage === 'carrousel' ? (
                <Carrousel items={liste} c={c} appareil={appareil} rendu={carte} />
            ) : c.affichage === 'liste' ? (
                <ul className="zb-categories__liste">{liste.map((r) => <li key={r.slug}>{carte(r)}</li>)}</ul>
            ) : (
                <div className="zb-grille" style={colonnesCss(c, appareil, 6)}>{liste.map(carte)}</div>
            )}
        </div>
    );
}

// ─────────────── Boutiques ───────────────
export function Boutiques({ c, contexte }) {
    const [mot, setMot] = useState('');
    const boutiques = useBoutiques(c.recherche ? mot.trim() : '');
    const appareil = contexte?.appareil || 'd';
    const [page, setPage] = useState(1);
    const [vue, setVue] = useVue(c);
    const parPage = Number(c.nombre) || 6;
    const toutes = boutiques || [];
    const pages = Math.max(1, Math.ceil(toutes.length / parPage));
    const items = c.chargement === 'voir-plus' ? toutes.slice(0, page * parPage) : c.chargement === 'pagination' ? toutes.slice((page - 1) * parPage, page * parPage) : toutes.slice(0, parPage);
    if (boutiques && !toutes.length && !mot) return contexte?.edition ? <div className="zb-vide"><i className="icon-store" /> Aucune boutique avec des fiches en ligne.</div> : null;
    const carte = (b) =>
        c.modele === 'compacte' ? (
            <Link href={`/store/${b.slug}`} className="zy-boutique" key={b.slug}>
                <span className="zy-boutique__initiale" aria-hidden="true">{b.title.charAt(0)}</span>
                <strong>{b.title}</strong>
                <span>{pluriel(b.products_count || 0, 'produit', 'produits')}</span>
            </Link>
        ) : (
            <StoreDefault source={b} key={b.slug} />
        );
    return (
        <div className="ps-store-list zb-boutiques">
            <EnTeteListe c={c} vue={vue} setVue={setVue} />
            {c.recherche ? (
                <div className="zb-recherche-locale">
                    <input className="form-control" type="search" value={mot} onChange={(e) => setMot(e.target.value)} placeholder="Rechercher une boutique…" aria-label="Rechercher une boutique" />
                </div>
            ) : null}
            {boutiques === null ? <div className="zb-chargement">Chargement…</div> : null}
            {vue === 'carrousel' ? (
                <Carrousel items={items} c={c} appareil={appareil} rendu={carte} />
            ) : vue === 'liste' ? (
                <div className="zb-liste-elements zb-boutiques--liste">{items.map(carte)}</div>
            ) : (
                <div className="zb-grille" style={colonnesCss(c, appareil, 3)}>{items.map(carte)}</div>
            )}
            <Pagination c={c} page={page} pages={pages} setPage={setPage} chargement={false} />
        </div>
    );
}

// ─────────────── Articles du blog ───────────────
const dateFr = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export function CarteArticle({ a, modele }) {
    return (
        <article className={`zb-article zb-article--${modele || 'grille'}`}>
            {a.image ? (
                <Link href={adresseArticle(a)} className="zb-article__image"><img src={a.image} alt="" loading="lazy" /></Link>
            ) : null}
            <div className="zb-article__corps">
                <p className="zb-article__date">{dateFr(a.publie_le)}</p>
                <h4><Link href={adresseArticle(a)}>{a.titre}</Link></h4>
                {a.resume && modele !== 'miniature' ? <p className="zb-article__resume">{a.resume}</p> : null}
                <Link href={adresseArticle(a)} className="zb-article__lire">Lire l’article <i className="icon-arrow-right" /></Link>
            </div>
        </article>
    );
}

export function Articles({ c, contexte }) {
    const appareil = contexte?.appareil || 'd';
    const [page, setPage] = useState(1);
    const [vue, setVue] = useVue(c);
    const res = useArticles({ categorie: c.categorie || '', page: c.chargement === 'pagination' ? page : 1 });
    const parPage = Number(c.nombre) || 3;
    const tous = res?.items || [];
    const items = c.chargement === 'voir-plus' ? tous.slice(0, page * parPage) : tous.slice(0, parPage);
    const pages = c.chargement === 'voir-plus' ? Math.ceil(tous.length / parPage) : res ? Math.ceil(res.total / (res.par_page || 12)) : 1;
    if (res && !tous.length) return contexte?.edition ? <div className="zb-vide"><i className="icon-blog" /> Aucun article publié.</div> : null;
    return (
        <div className="zb-articles">
            <EnTeteListe c={c} vue={vue} setVue={setVue} />
            {res === null ? <div className="zb-chargement">Chargement…</div> : null}
            {vue === 'carrousel' ? (
                <Carrousel items={items} c={c} appareil={appareil} rendu={(a) => <CarteArticle a={a} modele={c.modele} />} />
            ) : vue === 'liste' ? (
                <div className="zb-liste-elements">{items.map((a) => <CarteArticle key={a.id} a={a} modele="liste" />)}</div>
            ) : (
                <div className="zb-grille" style={colonnesCss(c, appareil, 3)}>{items.map((a) => <CarteArticle key={a.id} a={a} modele={c.modele} />)}</div>
            )}
            <Pagination c={c} page={page} pages={pages} setPage={setPage} chargement={res === null} />
        </div>
    );
}

// ─────────────── Bannières et sliders ───────────────
export function Banniere({ c, contexte }) {
    const appareil = contexte?.appareil || 'd';
    const image = appareil === 'm' && urlSure(c.image_mobile) ? urlSure(c.image_mobile) : urlSure(c.image);
    const hauteur = valeur(c.hauteur, appareil) || 320;
    const contenu = (
        <div className={`zb-banniere zb-banniere--${c.position_texte || 'gauche'}`} style={{ minHeight: `${hauteur}px`, ...(image ? { backgroundImage: `url("${image}")` } : {}) }}>
            {c.voile ? <span className="zb-banniere__voile" style={{ opacity: Number(c.voile) }} /> : null}
            <div className="zb-banniere__texte" style={c.couleur_texte_banniere ? { color: c.couleur_texte_banniere } : undefined}>
                {c.surtitre ? <p className="zb-banniere__surtitre">{c.surtitre}</p> : null}
                {c.titre ? <h3>{c.titre}</h3> : null}
                {c.sous_titre ? <p>{c.sous_titre}</p> : null}
                {c.texte_bouton && c.lien ? <span className="ps-btn">{c.texte_bouton}</span> : null}
            </div>
        </div>
    );
    if (!image && !c.titre) return contexte?.edition ? <div className="zb-vide"><i className="icon-picture" /> Bannière : choisissez une image</div> : null;
    return c.lien ? <Lien href={c.lien} className="zb-banniere-lien">{contenu}</Lien> : contenu;
}

export const EMPLACEMENTS_BANNIERES = [
    { value: 'accueil_principal', label: 'Accueil — grand carrousel' },
    { value: 'accueil_secondaire', label: 'Accueil — bannières à côté du carrousel' },
    { value: 'accueil_promotions', label: 'Accueil — bandeau promotions' },
    { value: 'rayons', label: 'Pages rayons et catalogue' },
    { value: 'blog', label: 'Blog' },
];

export function SliderBannieres({ c, contexte }) {
    const cms = useBannieres(c.source === 'cms' ? c.emplacement || 'accueil_principal' : '');
    const slides = c.source === 'cms'
        ? (cms || []).map((b) => ({ image: b.image, image_mobile: b.image_mobile, titre: b.titre, sous_titre: b.sous_titre, texte_bouton: b.texte_bouton, lien: b.lien }))
        : (c.slides || []);
    if (!slides.length) {
        return contexte?.edition ? <div className="zb-vide"><i className="icon-pictures" /> {c.source === 'cms' ? 'Aucune bannière publiée pour cet emplacement (Contenus › Bannières).' : 'Ajoutez des diapositives.'}</div> : null;
    }
    return (
        <div className="zb-slider ps-home-banner">
            <Slider dots={c.points !== false} arrows={c.fleches !== false} infinite={slides.length > 1} speed={700} slidesToShow={1} slidesToScroll={1}
                autoplay={c.defilement_auto !== false && !contexte?.edition} autoplaySpeed={Number(c.delai) || 5000} fade={c.transition === 'fondu'} {...fleches}
                className="ps-carousel">
                {slides.map((s, i) => (
                    <div key={i}><Banniere c={{ ...s, hauteur: c.hauteur, position_texte: c.position_texte, voile: c.voile }} contexte={contexte} /></div>
                ))}
            </Slider>
        </div>
    );
}

// ─────────────── Marques, témoignages ───────────────
export function Marques({ c, contexte }) {
    const marques = (c.marques || []).filter((m) => urlSure(m.logo) || m.nom);
    const appareil = contexte?.appareil || 'd';
    if (!marques.length) return contexte?.edition ? <div className="zb-vide"><i className="icon-diamond" /> Ajoutez les logos de marques à afficher.</div> : null;
    const carte = (m, i) => (
        <div className="zb-marque" key={i}>
            {m.lien ? <Lien href={m.lien}>{urlSure(m.logo) ? <img src={urlSure(m.logo)} alt={m.nom || ''} loading="lazy" /> : m.nom}</Lien> : urlSure(m.logo) ? <img src={urlSure(m.logo)} alt={m.nom || ''} loading="lazy" /> : <span>{m.nom}</span>}
        </div>
    );
    return (
        <div className="zb-marques ps-shop-brand">
            {c.titre ? <h3 className="zb-marques__titre">{c.titre}</h3> : null}
            {c.affichage === 'carrousel' ? <Carrousel items={marques} c={c} appareil={appareil} rendu={(m) => carte(m, m.nom)} /> : (
                <div className="zb-grille" style={colonnesCss(c, appareil, 6)}>{marques.map(carte)}</div>
            )}
        </div>
    );
}

export function Temoignages({ c, contexte }) {
    const items = c.temoignages || [];
    const appareil = contexte?.appareil || 'd';
    if (!items.length) return contexte?.edition ? <div className="zb-vide"><i className="icon-bubble-quote" /> Ajoutez des témoignages.</div> : null;
    const carte = (t, i) => (
        <blockquote className="zb-temoignage" key={i}>
            {t.note ? <p className="zb-temoignage__note" aria-label={`${t.note} sur 5`}>{'★'.repeat(Math.max(0, Math.min(5, Number(t.note))))}{'☆'.repeat(5 - Math.max(0, Math.min(5, Number(t.note))))}</p> : null}
            <p className="zb-temoignage__texte">{t.texte}</p>
            <footer>
                {urlSure(t.avatar) ? <img src={urlSure(t.avatar)} alt="" loading="lazy" /> : <span className="zb-temoignage__initiale">{(t.nom || '?').charAt(0)}</span>}
                <span><strong>{t.nom}</strong>{t.role ? <small>{t.role}</small> : null}</span>
            </footer>
        </blockquote>
    );
    return (
        <div className="zb-temoignages">
            {c.titre ? <h3>{c.titre}</h3> : null}
            {c.affichage === 'carrousel' ? <Carrousel items={items} c={c} appareil={appareil} rendu={(t) => carte(t, t.nom)} /> : (
                <div className="zb-grille" style={colonnesCss(c, appareil, 3)}>{items.map(carte)}</div>
            )}
        </div>
    );
}

// ─────────────── Compte à rebours, offres ───────────────
const finValide = (d) => d && !Number.isNaN(new Date(d).getTime());

export function CompteARebours({ c, contexte }) {
    const [fini, setFini] = useState(false);
    useEffect(() => {
        if (!finValide(c.date_fin)) return undefined;
        const t = setInterval(() => setFini(new Date(c.date_fin).getTime() <= Date.now()), 1000);
        return () => clearInterval(t);
    }, [c.date_fin]);
    if (!finValide(c.date_fin)) return contexte?.edition ? <div className="zb-vide"><i className="icon-hourglass" /> Choisissez la date de fin.</div> : null;
    if (fini && c.masquer_fini && !contexte?.edition) return null;
    return (
        <div className={`zb-rebours zb-rebours--${c.style_rebours || 'blocs'}`}>
            {c.titre ? <h4>{c.titre}</h4> : null}
            {fini ? <p className="zb-rebours__fin">{c.texte_fin || 'Offre terminée'}</p> : <CountDownSimple timeTillDate={new Date(c.date_fin).toISOString()} />}
        </div>
    );
}

export function OffreSpeciale({ c, contexte }) {
    const image = urlSure(c.image);
    return (
        <div className="zb-offre">
            <div className="zb-offre__visuel" style={image ? { backgroundImage: `url("${image}")` } : undefined}>
                <div className="zb-offre__texte">
                    {c.surtitre ? <p className="zb-offre__surtitre">{c.surtitre}</p> : null}
                    <h3>{c.titre || 'Offre spéciale'}</h3>
                    {c.sous_titre ? <p>{c.sous_titre}</p> : null}
                    {finValide(c.date_fin) ? <CompteARebours c={{ date_fin: c.date_fin, texte_fin: 'Offre terminée' }} contexte={contexte} /> : null}
                    {c.texte_bouton && c.lien ? <Lien href={c.lien} className="ps-btn">{c.texte_bouton}</Lien> : null}
                </div>
            </div>
            {c.afficher_produits !== false ? (
                <div className="zb-offre__produits">
                    <Produits c={{ source: c.source || 'promotions', nombre: c.nombre || 4, colonnes: c.colonnes || { d: 4, t: 2, m: 2 }, modele: c.modele, affichage: 'grille', produits: c.produits, rayon: c.rayon }} contexte={contexte} />
                </div>
            ) : null}
        </div>
    );
}

export function VenteFlash({ c, contexte }) {
    return (
        <div className="ps-deal-of-day zb-vente-flash">
            <div className="ps-section__header">
                <div className="ps-block--countdown-deal">
                    <div className="ps-block__left"><h3>{c.titre || 'Vente flash'}</h3></div>
                    {finValide(c.date_fin) ? (
                        <div className="ps-block__right">
                            <figure><figcaption>Se termine dans :</figcaption><CompteARebours c={{ date_fin: c.date_fin, texte_fin: c.texte_fin }} contexte={contexte} /></figure>
                        </div>
                    ) : null}
                </div>
                {c.lien_tout ? <Lien href={c.lien_tout}>Tout voir</Lien> : null}
            </div>
            <div className="ps-section__content">
                <Produits c={{ source: c.source || 'promotions', nombre: c.nombre || 8, colonnes: c.colonnes || { d: 5, t: 3, m: 2 }, modele: c.modele, affichage: c.affichage || 'carrousel', produits: c.produits, rayon: c.rayon }} contexte={contexte} />
            </div>
        </div>
    );
}
