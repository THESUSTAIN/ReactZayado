'use client';
/**
 * /recherche : recherche globale de la vitrine Zayado (2026-12-19). Un seul champ, tout l'écosystème :
 *   • services et pages d'information, articles du blog (GET /api/cms/recherche) ;
 *   • produits et boutiques de la Marketplace (API du catalogue, mêmes résultats que /search).
 * La recherche propre à la Marketplace (en-tête de ses pages, /search) reste inchangée.
 */
import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import PageContainer from '~/components/layouts/PageContainer';
import BreadCrumb from '~/components/elements/BreadCrumb';
import SearchResultProduct from '~/components/elements/products/SearchResultProduct';
import useGetProducts from '~/hooks/useGetProducts';

const dateFr = (iso) => {
    try {
        return iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    } catch {
        return '';
    }
};

function Resultats() {
    const params = useSearchParams();
    const router = useRouter();
    const q = (params.get('q') || '').trim();
    const [mot, setMot] = useState(q);
    const [contenus, setContenus] = useState(null);
    const [boutiques, setBoutiques] = useState([]);
    const { products, meta, loading, getStrapiProducts } = useGetProducts();

    useEffect(() => setMot(q), [q]);
    useEffect(() => {
        if (q.length < 2) {
            setContenus(null);
            setBoutiques([]);
            return;
        }
        let actif = true;
        setContenus(null);
        fetch(`/api/cms/recherche?q=${encodeURIComponent(q)}&limite=10`)
            .then((r) => (r.ok ? r.json() : { pages: [], articles: [] }))
            .catch(() => ({ pages: [], articles: [] }))
            .then((d) => actif && setContenus(d));
        fetch(`/api/catalogue/boutiques?q=${encodeURIComponent(q)}`)
            .then((r) => (r.ok ? r.json() : { items: [] }))
            .catch(() => ({ items: [] }))
            .then((d) => actif && setBoutiques((d.items || []).slice(0, 6)));
        getStrapiProducts({ pagination: { pageSize: 6 }, filters: { title: { $contains: q } } });
        return () => {
            actif = false;
        };
    }, [q, getStrapiProducts]);

    function rechercher(e) {
        e.preventDefault();
        router.push(mot.trim() ? `/recherche?q=${encodeURIComponent(mot.trim())}` : '/recherche');
    }

    const nbProduits = meta?.pagination?.total || 0;
    const pret = contenus !== null && !loading;
    const total = (contenus?.pages?.length || 0) + (contenus?.articles?.length || 0) + nbProduits + boutiques.length;

    return (
        <div className="ps-page--single zy-recherche-page">
            <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Recherche' }]} />
            <div className="ps-container">
                <h1 className="zy-recherche-page__titre">Rechercher sur Zayado</h1>
                <p className="zy-recherche-page__intro">Services, accompagnement, articles, produits et boutiques : tout l’écosystème Zayado.</p>
                <form className="zy-recherche-page__form" onSubmit={rechercher} role="search">
                    <input type="search" className="form-control" value={mot} onChange={(e) => setMot(e.target.value)}
                        placeholder="Ex. : déléguer, reprise, trésorerie, VisionAct…" aria-label="Rechercher sur Zayado" autoFocus />
                    <button type="submit" className="ps-btn">Rechercher</button>
                </form>

                {q.length < 2 ? (
                    <p className="zy-recherche-page__vide">Saisissez au moins deux lettres.</p>
                ) : !pret ? (
                    <p className="zy-recherche-page__vide" role="status">Recherche en cours…</p>
                ) : total === 0 ? (
                    <div className="zy-recherche-page__vide" role="status">
                        <p>Aucun résultat pour « {q} ».</p>
                        <p>Essayez un autre mot, ou <Link href="/contact">écrivez-nous</Link> : nous vous orienterons.</p>
                    </div>
                ) : (
                    <div className="zy-recherche-page__groupes" data-testid="recherche-resultats">
                        {contenus.pages?.length ? (
                            <section className="zy-recherche-groupe">
                                <h2>Services et pages <span>{contenus.pages.length}</span></h2>
                                <ul className="zy-recherche-liste">
                                    {contenus.pages.map((x) => (
                                        <li key={x.adresse}>
                                            <Link href={x.adresse}>{x.titre}</Link>
                                            {x.extrait ? <p>{x.extrait}</p> : null}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ) : null}
                        {contenus.articles?.length ? (
                            <section className="zy-recherche-groupe">
                                <h2>Articles du blog <span>{contenus.articles.length}</span></h2>
                                <ul className="zy-recherche-liste">
                                    {contenus.articles.map((x) => (
                                        <li key={x.adresse}>
                                            <Link href={x.adresse}>{x.titre}</Link>
                                            {x.date ? <small>{dateFr(x.date)}</small> : null}
                                            {x.extrait ? <p>{x.extrait}</p> : null}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ) : null}
                        {nbProduits ? (
                            <section className="zy-recherche-groupe">
                                <h2>Produits de la Marketplace <span>{nbProduits}</span></h2>
                                <div className="zy-recherche-produits">
                                    {products.map((p) => <SearchResultProduct product={p} key={p.id} />)}
                                </div>
                                <Link className="zy-recherche-tout" href={`/search?keyword=${encodeURIComponent(q)}`}>Voir tous les produits correspondants →</Link>
                            </section>
                        ) : null}
                        {boutiques.length ? (
                            <section className="zy-recherche-groupe">
                                <h2>Boutiques <span>{boutiques.length}</span></h2>
                                <ul className="zy-recherche-liste">
                                    {boutiques.map((b) => (
                                        <li key={b.slug}>
                                            <Link href={`/store/${b.slug}`}>{b.nom}</Link>
                                            {b.description ? <p>{String(b.description).slice(0, 160)}</p> : null}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ) : null}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function RecherchePage() {
    return (
        <PageContainer>
            <Suspense fallback={null}>
                <Resultats />
            </Suspense>
        </PageContainer>
    );
}
