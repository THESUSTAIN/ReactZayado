import React from 'react';
import Link from 'next/link';
import { getStrapiImageURL } from '~/services/strapiServices/image/getStrapiImageService';
import { prix } from '~/zayado/format';

/**
 * Éléments d'affichage d'un produit (prix en euros, vignette, titre, badge de stock).
 * Aucune promotion ni note inventée : le catalogue Zayado n'en gère pas.
 */
export default function useProduct(product, productID) {
    const productPrice = (
        <p className="ps-product__price">{prix(product?.price)}</p>
    );

    const productThumbnailImage = (
        <img
            src={getStrapiImageURL(product?.thumbnail)}
            alt={product?.title || ''}
            loading="lazy"
            width={400}
            height={400}
            style={{ width: '100%', height: 'auto', aspectRatio: '1 / 1', objectFit: 'cover' }}
        />
    );

    const productName = product ? (
        <Link href={`/product/${productID}`} className="ps-product__title">
            {product.title}
        </Link>
    ) : null;

    const getBadge = () =>
        product?.is_out_of_stock ? <div className="ps-product__badge out-stock">Épuisé</div> : null;

    const vendeur = product?.product_store ? (
        <Link href={`/store/${product.product_store.slug}`} className="ps-product__vendor">
            {product.product_store.title}
        </Link>
    ) : null;

    return {
        thumbnailImage: productThumbnailImage,
        price: productPrice,
        getHeadingPrice: productPrice,
        badge: () => getBadge(),
        brand: vendeur,
        vendeur,
        title: productName,
        productName,
    };
}
