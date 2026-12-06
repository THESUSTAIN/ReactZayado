import React from 'react';
import { pluriel } from '~/zayado/format';
import { ContacterVendeur } from '~/zayado/messagerie';

/** Fiche boutique : uniquement ce que le vendeur a renseigné (nom, présentation, site). */
export default function ModuleStoreInformation({ store }) {
    if (!store) return null;
    return (
        <div className="ps-block--vendor">
            <div className="ps-block__thumbnail zy-boutique-vignette" aria-hidden="true">
                <span className="zy-avatar zy-avatar--grand">{store.title.charAt(0).toUpperCase()}</span>
            </div>
            <div className="ps-block__container">
                <div className="ps-block__header">
                    <h1 className="zy-boutique-nom">{store.title}</h1>
                    <p>{pluriel(store.products_count || 0, 'fiche en ligne', 'fiches en ligne')}</p>
                </div>
                {store.description && (
                    <>
                        <div className="ps-block__divider"></div>
                        <div className="ps-block__content">
                            <p className="zy-texte-vendeur">{store.description}</p>
                        </div>
                    </>
                )}
                {store.contact_direct && <ContacterVendeur boutiqueSlug={store.slug} boutique={store.title} />}
                {store.site && (
                    <div className="ps-block__footer">
                        <a href={store.site} target="_blank" rel="noopener noreferrer nofollow ugc" className="ps-btn ps-btn--fullwidth ps-btn--outline">
                            Site du vendeur
                        </a>
                    </div>
                )}
            </div>
        </div>
    );
}
