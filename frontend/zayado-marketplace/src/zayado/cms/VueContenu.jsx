'use client';
/**
 * Affichage d'une page ou d'un article du CMS (données lues par le serveur, voir app/[...adresse]/page.jsx) :
 * titre, « En bref » (résumé pour les moteurs IA), contenu, questions fréquentes du bloc SEO / GEO.
 */
import React from 'react';
import Link from 'next/link';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import ContenuCms from '~/zayado/ContenuCms';
import http from '~/services/httpService';
import { adresseArticle } from '~/zayado/cms/adresses';
import ZoneBuilder, { useMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';

const date = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

function EnBref({ texte }) {
    if (!texte?.trim()) return null;
    return (
        <aside className="zy-en-bref" data-testid="contenu-en-bref">
            <strong>En bref</strong>
            <p>{texte}</p>
        </aside>
    );
}

function Faq({ items }) {
    if (!items?.length) return null;
    return (
        <section className="zy-faq" data-testid="contenu-faq">
            <h2>Questions fréquentes</h2>
            {items.map((q, i) => (
                <details key={i} open={i === 0}>
                    <summary>{q.question}</summary>
                    <p>{q.reponse}</p>
                </details>
            ))}
        </section>
    );
}

/** Corps d'une page ou d'un article (module métier du Page Builder pour « Article du blog »).
 * reglages.modele (articles) : « 1 » classique (défaut), « 2 » image en bandeau, « 3 » avec barre latérale. */
export function CorpsContenu({ c, reglages = {} }) {
    const article = c.type === 'article';
    const modele = article ? String(reglages.modele || '1') : '1';
    const corps = (
        <article className="zy-article">
            {modele === '2' && c.image ? null : <h1 className="zy-titre-page">{c.titre}</h1>}
            {article ? (
                <p className="zy-article__meta">
                    {date(c.publie_le)}
                    {c.auteur ? ` · ${c.auteur}` : ''}
                    {c.categories?.map((x) => (
                        <React.Fragment key={x.id}>
                            {' · '}
                            <Link href={`/blog?categorie=${x.slug}`}>{x.nom}</Link>
                        </React.Fragment>
                    ))}
                </p>
            ) : null}
            <EnBref texte={c.geo_resume} />
            {article && c.image && modele !== '2' ? (
                <figure className="zy-article__une">
                    <img src={c.image} alt="" />
                </figure>
            ) : null}
            {c.editable === false ? (
                <p>
                    <Link href="/">Retour à l&apos;accueil</Link>
                </p>
            ) : (
                <ContenuCms texte={c.contenu} />
            )}
            <Faq items={c.geo_faq} />
            {article && c.tags?.length ? (
                <div className="zy-article__tags">
                    {c.tags.map((t) => (
                        <Link key={t} href={`/blog?tag=${encodeURIComponent(t)}`}>#{t}</Link>
                    ))}
                </div>
            ) : null}
        </article>
    );
    return (
        <section className={`zy-blog${modele !== '1' ? ` zb-article-modele-${modele}` : ''}`} data-testid={article ? 'vitrine-article' : 'vitrine-page'}>
            {modele === '2' && c.image ? (
                <div className="zb-article-bandeau" style={{ backgroundImage: `url("${String(c.image).replace(/["\\)]/g, '')}")` }}>
                    <h1 className="zy-titre-page">{c.titre}</h1>
                </div>
            ) : null}
            <div className="container">
                {modele === '3' ? (
                    <div className="zb-article-avec-barre">
                        {corps}
                        <aside className="zb-blog__laterale">
                            <h4>Articles récents</h4>
                            <ArticlesRecents exclure={c.id} />
                        </aside>
                    </div>
                ) : (
                    corps
                )}
            </div>
        </section>
    );
}

function ArticlesRecents({ exclure }) {
    const [items, setItems] = React.useState([]);
    React.useEffect(() => {
        http.get('/cms/articles').then((r) => setItems((r.data.items || []).filter((a) => a.id !== exclure).slice(0, 5))).catch(() => setItems([]));
    }, [exclure]);
    return (
        <ul>
            {items.map((a) => (
                <li key={a.id}><Link href={adresseArticle(a)}>{a.titre}</Link></li>
            ))}
        </ul>
    );
}

/** Données de la rubrique Pages pour le widget « Contenu de la page » (lecture seule). */
export const infosPage = (c) => ({ id: c.id, titre: c.titre, contenu: c.contenu, editable: c.editable, geo_resume: c.geo_resume, geo_faq: c.geo_faq });

export default function VueContenu({ c }) {
    const article = c.type === 'article';
    const avecBuilder = !!useMiseEnPage()?.doc?.sections?.length;
    const fil = [{ text: 'Accueil', url: '/' }, ...(article ? [{ text: 'Blog', url: '/blog' }] : []), { text: c.titre }];
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single">
                {avecBuilder ? null : <BreadCrumb breacrumb={fil} />}
                <ZoneBuilder
                    page={article ? { titre: c.titre } : infosPage(c)}
                    nomModule={article ? 'Article du blog' : 'Contenu de la page'}
                    module={(reglages) => <CorpsContenu c={c} reglages={reglages} />}
                />
            </div>
        </PageContainer>
    );
}
