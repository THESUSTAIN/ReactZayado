'use client';
/**
 * Rendu des modules métier dans le Canvas de l'éditeur : le vrai module quand il s'affiche sans contexte de route
 * (accueil d'origine, liste des produits, blog, boutiques, fiche produit d'exemple), sinon un bloc protégé qui
 * décrit le module (panier, paiement, favoris… dépendent de la session du visiteur).
 */
import React, { Suspense, useEffect } from 'react';
import DefaultHomeContent from '~/components/partials/homepage/home-default/DefaultHomeContent';
import useGetProducts from '~/hooks/useGetProducts';
import ModuleBoutique from '../modules/ModuleBoutique';
import ModuleBlog from '../modules/ModuleBlog';
import ModuleBoutiques from '../modules/ModuleBoutiques';
import ModuleProduit from '../modules/ModuleProduit';
import { useProduits } from '../widgets/donnees';

const NOMS_SYSTEME = {
    panier: 'Panier',
    commande: 'Paiement de la commande',
    favoris: 'Favoris',
    comparateur: 'Comparateur',
    'suivi-commande': 'Suivi des commandes',
    'boutique-vendeur': 'Boutique d’un vendeur',
};

function Protege({ nom, texte }) {
    return (
        <div className="zbe-module-protege">
            <i className="icon-lock" />
            <div>
                <strong>{nom}</strong>
                <p>{texte || 'Composant métier protégé : son fonctionnement reste celui de la Marketplace. Placez-le, entourez-le de sections et réglez sa disposition dans le panneau de droite.'}</p>
            </div>
        </div>
    );
}

function ProduitExemple({ reglages }) {
    const { items } = useProduits({ source: 'recents', nombre: 1 });
    const { loading, error, getStrapiProduct, product } = useGetProducts();
    const id = items[0]?.id;
    useEffect(() => {
        if (id) getStrapiProduct(id);
    }, [id, getStrapiProduct]);
    if (!id) return <Protege nom="Fiche produit" texte="Aucune fiche en ligne pour l’aperçu : la fiche réelle s’affichera ici." />;
    return <ModuleProduit product={product} loading={loading || !product} error={error} reglages={reglages} />;
}

/** cle du document → nom du module, rendu (réglages) → élément. */
export function moduleApercu(cle, page) {
    const [type, ref] = String(cle || '').split(':');
    if (type === 'vitrine') {
        switch (ref) {
            case 'accueil':
                return { nom: 'Accueil d’origine', rendu: () => <DefaultHomeContent /> };
            case 'boutique':
                return { nom: 'Liste des produits', rendu: (r) => <div className="ps-container"><Suspense fallback={null}><ModuleBoutique reglages={r} /></Suspense></div> };
            case 'blog':
                return { nom: 'Blog', rendu: (r) => <Suspense fallback={null}><ModuleBlog reglages={r} /></Suspense> };
            case 'boutiques':
                return { nom: 'Liste des boutiques', rendu: (r) => <div className="ps-container"><ModuleBoutiques reglages={r} /></div> };
            case 'produit':
                return { nom: 'Fiche produit', rendu: (r) => <ProduitExemple reglages={r} /> };
            case 'article':
                return { nom: 'Article du blog', rendu: () => <Protege nom="Article du blog" texte="Le texte de chaque article (Contenus › Blog) s’affiche ici, avec le modèle Single choisi." /> };
            default:
                return { nom: ref, rendu: () => <Protege nom={ref} /> };
        }
    }
    if ((type === 'page' || type === 'systeme') && page?.systeme) {
        const nom = NOMS_SYSTEME[page.slug] || page.titre;
        return { nom, rendu: () => <Protege nom={nom} /> };
    }
    return { nom: '', rendu: null };
}
