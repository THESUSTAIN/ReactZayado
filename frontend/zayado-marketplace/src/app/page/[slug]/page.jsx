'use client';
/** Page de contenu publiée (GET /api/cms/pages/{slug}) : à propos, contact, FAQ, devenir vendeur, pages libres. */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Spin } from 'antd';
import http from '~/services/httpService';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import ContenuCms from '~/zayado/ContenuCms';
import { ROUTES_SYSTEME } from '~/zayado/cms/adresses';

export default function PageCms() {
    const { slug } = useParams();
    const router = useRouter();
    const [p, setP] = useState(null);
    useEffect(() => {
        // Page fonctionnelle (panier, commande…) : sa vraie route de la vitrine.
        if (ROUTES_SYSTEME[slug]) {
            router.replace(ROUTES_SYSTEME[slug]);
            return;
        }
        setP(null);
        http.get(`/cms/pages/${encodeURIComponent(slug)}`).then((r) => setP(r.data)).catch(() => setP(false));
    }, [slug, router]);
    const vide = p && !p.editable;
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: p ? p.titre : 'Page' }]} />
                <section className="zy-blog" data-testid="vitrine-page">
                    <div className="container">
                        <div className="zy-article">
                            {p === null ? <Spin /> : null}
                            {p === false ? (
                                <div data-testid="page-introuvable">
                                    <h1 className="zy-titre-page">Page introuvable</h1>
                                    <p>Cette page n&apos;existe pas ou n&apos;est plus en ligne. <Link href="/">Retour à l&apos;accueil</Link></p>
                                </div>
                            ) : null}
                            {p ? (
                                <>
                                    <h1 className="zy-titre-page">{p.titre}</h1>
                                    {vide ? <p><Link href="/">Retour à l&apos;accueil</Link></p> : <ContenuCms texte={p.contenu} />}
                                </>
                            ) : null}
                        </div>
                    </div>
                </section>
            </div>
        </PageContainer>
    );
}
