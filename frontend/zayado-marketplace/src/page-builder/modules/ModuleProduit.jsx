'use client';
/**
 * Module métier « Fiche produit » (/product/[pid]) : détail de la fiche, panier, vendeur, produits associés.
 * Réglages du Page Builder : modèle Martfury (Default, Extended, Full Content, Boxed, Sidebar), colonne
 * d'informations, produits associés. Réglages vides : rendu d'origine à l'identique (Default).
 */
import React from 'react';
import Link from 'next/link';
import SkeletonProductDetail from '~/components/elements/skeletons/SkeletonProductDetail';
import ProductDetailFullwidth from '~/components/elements/detail/ProductDetailFullwidth';
import ProductDetailExtended from '~/components/elements/detail/ProductDetailExtended';
import ProductDetailFullContent from '~/components/elements/detail/ProductDetailFullContent';
import ProductDetailBox from '~/components/elements/detail/ProductDetailBox';
import ProductDetailSidebar from '~/components/elements/detail/ProductDetailSidebar';
import RelatedProduct from '~/components/partials/product/RelatedProduct';
import ProductWidgets from '~/components/partials/product/ProductWidgets';

const MODELES = {
    default: ProductDetailFullwidth,
    extended: ProductDetailExtended,
    'full-content': ProductDetailFullContent,
    boxed: ProductDetailBox,
    sidebar: ProductDetailSidebar,
};

export default function ModuleProduit({ product, loading, error, reglages = {} }) {
    const Detail = MODELES[reglages.modele] || ProductDetailFullwidth;
    let contenu;
    if (loading) contenu = <SkeletonProductDetail />;
    else if (product) contenu = <Detail product={product} />;
    else
        contenu = (
            <div className="zy-vide" role="alert">
                <h3>{error ? 'Le produit ne peut pas être affiché pour le moment' : "Ce produit n'est pas ou plus en vente"}</h3>
                <Link className="ps-btn" href="/shop">
                    Voir les autres produits
                </Link>
            </div>
        );
    const colonne = reglages.barre_widgets !== false;
    return (
        <div className={`ps-page--product${reglages.modele === 'boxed' ? ' ps-page--product-box' : ''}`}>
            <div className="ps-container">
                <div className="ps-page__container">
                    <div className="ps-page__left" style={colonne ? undefined : { maxWidth: '100%', flexBasis: '100%', paddingRight: 0 }}>{contenu}</div>
                    {colonne ? (
                        <div className="ps-page__right">
                            <ProductWidgets product={product} />
                        </div>
                    ) : null}
                </div>
                {product && reglages.produits_associes !== false && <RelatedProduct product={product} />}
            </div>
        </div>
    );
}
