'use client';
/**
 * Paramètres de la page (panneau de droite sans sélection) : affichage de l'en-tête et du pied, fond, classes et CSS
 * de la page. Les données administratives (titre, adresse, statut, SEO, GEO) restent dans la rubrique Pages :
 * elles sont rappelées ici en lecture seule, avec un lien.
 */
import React from 'react';
import Link from 'next/link';
import { Controle, Groupe } from './Controles';

const CONTROLES = [
    { cle: 'masquer_entete', libelle: 'Masquer l’en-tête du site', type: 'interrupteur' },
    { cle: 'masquer_pied', libelle: 'Masquer le pied de page', type: 'interrupteur' },
    { cle: 'couleur_fond', libelle: 'Couleur de fond de la page', type: 'couleur' },
    { cle: 'classes', libelle: 'Classes CSS de la page', type: 'texte' },
    { cle: 'css', libelle: 'CSS de la page', type: 'code', aide: '« selector » désigne la page (.zb-page). @import, expression() et javascript: sont refusés.' },
];

export default function ParametresPage({ ed, doc, info }) {
    const reglages = doc.settings || {};
    const maj = (cle, v) => ed.majReglagesPage(cle, v);
    return (
        <div className="zbe-reglages" data-testid="zbe-parametres-page">
            <div className="zbe-reglages__tete">
                <i className="icon-cog" />
                <div>
                    <strong>Paramètres de la page</strong>
                    <small className="zbe-note">Sélectionnez un élément du Canvas pour le régler.</small>
                </div>
            </div>
            <Groupe titre="Affichage" ouvert>
                {CONTROLES.map((c) => <Controle key={c.cle} controle={c} valeurs={reglages} appareil={ed.appareil} onChange={maj} />)}
            </Groupe>
            <Groupe titre="Données de la page (rubrique Pages)" ouvert={!!info.page}>
                {info.page ? (
                    <dl className="zbe-infos">
                        <dt>Titre</dt><dd>{info.page.titre}</dd>
                        <dt>Adresse</dt><dd>/{info.page.slug}</dd>
                        <dt>Statut</dt><dd>{info.page.statut}</dd>
                        <dd className="zbe-note">Titre, adresse, statut, contenu, SEO et GEO se modifient dans Pages : le Page Builder ne les écrase jamais.</dd>
                        <dd><Link href={`/espace-admin/cms/pages/${info.page.id}`} target="_blank">Ouvrir dans Pages <i className="icon-launch" /></Link></dd>
                    </dl>
                ) : (
                    <p className="zbe-note">{info.nom} — {info.adresse}. Cette page de la vitrine n’a pas de fiche dans Pages : son référencement reste celui de la vitrine.</p>
                )}
            </Groupe>
        </div>
    );
}
