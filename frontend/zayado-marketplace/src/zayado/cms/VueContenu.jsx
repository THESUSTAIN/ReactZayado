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

export default function VueContenu({ c }) {
    const article = c.type === 'article';
    const fil = [{ text: 'Accueil', url: '/' }, ...(article ? [{ text: 'Blog', url: '/blog' }] : []), { text: c.titre }];
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single">
                <BreadCrumb breacrumb={fil} />
                <section className="zy-blog" data-testid={article ? 'vitrine-article' : 'vitrine-page'}>
                    <div className="container">
                        <article className="zy-article">
                            <h1 className="zy-titre-page">{c.titre}</h1>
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
                            {article && c.image ? (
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
                    </div>
                </section>
            </div>
        </PageContainer>
    );
}
