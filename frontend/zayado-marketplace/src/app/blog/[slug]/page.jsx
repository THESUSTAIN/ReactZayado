'use client';
/** Article publié du blog (GET /api/cms/articles/{slug}). */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Spin } from 'antd';
import http from '~/services/httpService';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import ContenuCms from '~/zayado/ContenuCms';

const date = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export default function ArticlePage() {
    const { slug } = useParams();
    const [a, setA] = useState(null);
    useEffect(() => {
        setA(null);
        http.get(`/cms/articles/${encodeURIComponent(slug)}`).then((r) => setA(r.data)).catch(() => setA(false));
    }, [slug]);
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Blog', url: '/blog' }, { text: a ? a.titre : 'Article' }]} />
                <section className="zy-blog" data-testid="vitrine-article">
                    <div className="container">
                        {a === null ? <Spin /> : null}
                        {a === false ? (
                            <div className="zy-article" data-testid="article-introuvable">
                                <h1 className="zy-titre-page">Article introuvable</h1>
                                <p>Cet article n&apos;existe pas ou n&apos;est plus en ligne. <Link href="/blog">Voir tous les articles</Link></p>
                            </div>
                        ) : null}
                        {a ? (
                            <article className="zy-article">
                                <h1 className="zy-titre-page">{a.titre}</h1>
                                <p className="zy-article__meta">
                                    {date(a.publie_le)}
                                    {a.auteur ? ` · ${a.auteur}` : ''}
                                    {a.categories?.map((c) => (
                                        <React.Fragment key={c.id}>
                                            {' · '}
                                            <Link href={`/blog?categorie=${c.slug}`}>{c.nom}</Link>
                                        </React.Fragment>
                                    ))}
                                </p>
                                {a.image ? (
                                    <figure className="zy-article__une">
                                        <img src={a.image} alt="" />
                                    </figure>
                                ) : null}
                                <ContenuCms texte={a.contenu} />
                                {a.tags?.length ? (
                                    <div className="zy-article__tags">
                                        {a.tags.map((t) => (
                                            <Link key={t} href={`/blog?tag=${encodeURIComponent(t)}`}>#{t}</Link>
                                        ))}
                                    </div>
                                ) : null}
                            </article>
                        ) : null}
                    </div>
                </section>
            </div>
        </PageContainer>
    );
}
