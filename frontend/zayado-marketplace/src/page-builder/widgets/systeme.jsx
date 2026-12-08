'use client';
/**
 * Composants SYSTÈME (métier, protégés) : ni supprimables, ni duplicables, ni enregistrables comme modèles.
 *  • systeme-module  : le module métier de la page (panier, paiement, favoris, comparateur, suivi des commandes,
 *                      boutique d'un vendeur, liste des produits, fiche produit, blog…). Son code reste celui de la
 *                      vitrine ; le Builder n'en règle que la disposition autorisée (réglages « Module »).
 *  • systeme-contenu : le contenu de la page géré dans la rubrique Pages (titre, « En bref », texte, FAQ) — lu,
 *                      jamais modifié par le Builder.
 */
import React from 'react';
import ContenuCms from '~/zayado/ContenuCms';

export function ModuleSysteme({ c, contexte }) {
    const m = contexte?.module;
    if (typeof m === 'function') return <div className="zb-module">{m(c || {})}</div>;
    if (m) return <div className="zb-module">{m}</div>;
    return (
        <div className="zb-vide zb-vide--systeme">
            <i className="icon-lock" /> Module métier de la page{contexte?.nomModule ? ` : ${contexte.nomModule}` : ''} (protégé)
        </div>
    );
}

export function ContenuPage({ c, contexte }) {
    const p = contexte?.page;
    if (!p) {
        return contexte?.edition ? (
            <div className="zb-vide zb-vide--systeme"><i className="icon-lock" /> Contenu géré dans la rubrique Pages</div>
        ) : null;
    }
    return (
        <article className="zy-article zb-contenu-page">
            {c.afficher_titre !== false ? <h1 className="zy-titre-page">{p.titre}</h1> : null}
            {c.afficher_en_bref !== false && p.geo_resume?.trim() ? (
                <aside className="zy-en-bref"><strong>En bref</strong><p>{p.geo_resume}</p></aside>
            ) : null}
            {p.editable === false ? null : <ContenuCms texte={p.contenu} />}
            {c.afficher_faq !== false && p.geo_faq?.length ? (
                <section className="zy-faq">
                    <h2>Questions fréquentes</h2>
                    {p.geo_faq.map((q, i) => (
                        <details key={i} open={i === 0}>
                            <summary>{q.question}</summary>
                            <p>{q.reponse}</p>
                        </details>
                    ))}
                </section>
            ) : null}
            {contexte?.edition && !p.contenu?.trim() && p.editable !== false ? (
                <p className="zb-note-edition">Texte vide : il se rédige dans Contenus › Pages, pas dans le Builder.</p>
            ) : null}
        </article>
    );
}
