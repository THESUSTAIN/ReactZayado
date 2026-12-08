'use client';
/**
 * Module métier « Blog » : articles publiés (GET /api/cms/articles), filtres par catégorie et mot-clé, pagination.
 * Réglages du Page Builder : modèle Grid / Small Thumb, barre latérale à gauche / à droite (Martfury Blog Left /
 * Right Sidebar). Réglages vides : rendu d'origine à l'identique.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Spin } from 'antd';
import http from '~/services/httpService';
import { adresseArticle } from '~/zayado/cms/adresses';

const date = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

function lien({ categorie, tag, page }) {
    const p = new URLSearchParams();
    if (categorie) p.set('categorie', categorie);
    if (tag) p.set('tag', tag);
    if (page > 1) p.set('page', String(page));
    const q = p.toString();
    return q ? `/blog?${q}` : '/blog';
}

export default function ModuleBlog({ reglages = {} }) {
    const sp = useSearchParams();
    const categorie = sp.get('categorie') || '';
    const tag = sp.get('tag') || '';
    const page = Math.max(1, Number(sp.get('page')) || 1);
    const [cats, setCats] = useState([]);
    const [res, setRes] = useState(null);

    useEffect(() => {
        http.get('/cms/categories-articles').then((r) => setCats(r.data.items || [])).catch(() => setCats([]));
    }, []);
    useEffect(() => {
        setRes(null);
        http.get('/cms/articles', { params: { categorie, tag, page } })
            .then((r) => setRes(r.data))
            .catch(() => setRes({ items: [], total: 0, par_page: 12 }));
    }, [categorie, tag, page]);

    const pages = res ? Math.ceil(res.total / res.par_page) : 0;
    const nomCat = (id) => cats.find((c) => c.id === id)?.nom;
    const barre = reglages.barre_laterale && reglages.barre_laterale !== 'aucune' ? reglages.barre_laterale : '';
    const laterale = barre ? (
        <aside className="zb-blog__laterale" data-testid="blog-laterale">
            <h4>Catégories</h4>
            <ul>
                <li><Link href="/blog">Tous les articles</Link></li>
                {cats.map((c) => <li key={c.id}><Link href={lien({ categorie: c.slug })}>{c.nom}</Link></li>)}
            </ul>
        </aside>
    ) : null;
    return (
        <section className={`zy-blog${barre ? ` zb-blog--barre zb-blog--${barre}` : ''}`} data-testid="vitrine-blog">
            {barre === 'gauche' ? laterale : null}
            <div className="container">
                <h1 className="zy-titre-page">Le blog{tag ? ` · ${tag}` : ''}</h1>
                {cats.length ? (
                    <nav className="zy-blog__filtres" aria-label="Catégories du blog">
                        <Link href="/blog" className={!categorie ? 'actif' : ''}>Tout</Link>
                        {cats.map((c) => (
                            <Link key={c.id} href={lien({ categorie: c.slug })} className={categorie === c.slug ? 'actif' : ''}>{c.nom}</Link>
                        ))}
                    </nav>
                ) : null}
                {res === null ? <Spin /> : null}
                {res && !res.items.length ? <p className="zy-note" data-testid="blog-vide">Aucun article pour le moment.</p> : null}
                {res?.items.length ? (
                    <div className={`zy-blog__grille${reglages.modele === 'miniature' ? ' zb-blog--miniature' : ''}`}>
                        {res.items.map((a) => (
                            <article key={a.id} className="zy-blog__carte" data-testid="blog-carte">
                                <Link href={adresseArticle(a)} className="zy-blog__image">
                                    {a.image ? <img src={a.image} alt="" loading="lazy" /> : null}
                                </Link>
                                <div className="zy-blog__corps">
                                    <small>
                                        {date(a.publie_le)}
                                        {a.categorie_ids.map(nomCat).filter(Boolean).length ? ` · ${a.categorie_ids.map(nomCat).filter(Boolean).join(', ')}` : ''}
                                    </small>
                                    <h3><Link href={adresseArticle(a)}>{a.titre}</Link></h3>
                                    {a.resume ? <p>{a.resume}</p> : null}
                                </div>
                            </article>
                        ))}
                    </div>
                ) : null}
                {pages > 1 ? (
                    <nav className="zy-blog__pagination" aria-label="Pages du blog">
                        {page > 1 ? <Link className="ps-btn ps-btn--outline" href={lien({ categorie, tag, page: page - 1 })}>Précédents</Link> : null}
                        {page < pages ? <Link className="ps-btn" href={lien({ categorie, tag, page: page + 1 })}>Suivants</Link> : null}
                    </nav>
                ) : null}
            </div>
            {barre === 'droite' ? laterale : null}
        </section>
    );
}

