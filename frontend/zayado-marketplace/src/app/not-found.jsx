'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import PageContainer from '~/components/layouts/PageContainer';
import http from '~/services/httpService';
import ContenuCms from '~/zayado/ContenuCms';
import ZoneBuilder, { FournisseurMiseEnPage } from '~/page-builder/rendu/ZoneBuilder';

export default function NotFound() {
    // Texte de la page système « 404 » rédigé dans le CMS (/espace-admin/cms/pages), s'il y en a un.
    const [page, setPage] = useState(null);
    // Mise en page publiée dans le Page Builder (page système « 404 ») ; sans elle, la page d'origine.
    const [doc, setDoc] = useState(null);
    useEffect(() => {
        http.get('/cms/pages/404').then((r) => setPage(r.data || null)).catch(() => setPage(null));
        http.get('/cms/builder/rendu', { params: { cle: 'systeme:404' } })
            .then((r) => setDoc(r.data?.contenu?.sections?.length ? r.data.contenu : null))
            .catch(() => setDoc(null));
    }, []);
    const texte = page?.contenu || '';
    const origine = (
        <div className="ps-page--404">
            <div className="container">
                <div className="ps-section__content">
                    <figure>
                        <h1 className="zy-404">404</h1>
                        <h3>Cette page n'existe pas</h3>
                        <p>
                            Elle a peut-être été déplacée ou supprimée.{' '}
                            <Link href="/">Retour à l'accueil</Link>
                        </p>
                    </figure>
                    {texte.trim() ? <ContenuCms texte={texte} /> : null}
                </div>
            </div>
        </div>
    );
    return (
        <FournisseurMiseEnPage cle="systeme:404" doc={doc} page={page ? { ...page, editable: true } : null} nomPage="Page 404">
            <PageContainer>
                <ZoneBuilder module={origine} page={page ? { ...page, editable: true } : null} nomModule="Page 404" />
            </PageContainer>
        </FournisseurMiseEnPage>
    );
}
