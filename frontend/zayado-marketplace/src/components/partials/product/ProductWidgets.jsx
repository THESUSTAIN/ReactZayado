import React from 'react';
import Link from 'next/link';

/** Colonne de droite de la fiche : la boutique du produit et l'invitation à vendre (rien de factice). */
const ProductWidgets = ({ product }) => (
    <section>
        {product?.product_store && (
            <aside className="widget widget_product widget_features zy-widget-boutique">
                <p className="zy-widget-titre">Vendu par</p>
                <h4>{product.product_store.title}</h4>
                <Link className="ps-btn ps-btn--outline" href={`/store/${product.product_store.slug}`}>
                    Voir la boutique
                </Link>
            </aside>
        )}
        <aside className="widget widget_sell-on-site">
            <p>
                <i className="icon-store" /> Vous créez ou fabriquez ?
                <Link href="/vendor/become-a-vendor"> Vendez sur Zayado</Link>
            </p>
        </aside>
    </section>
);

export default ProductWidgets;
