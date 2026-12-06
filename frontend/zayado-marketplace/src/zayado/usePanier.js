'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import useGetProducts from '~/hooks/useGetProducts';
import useEcomerce from '~/hooks/useEcomerce';

/**
 * Panier enrichi par le catalogue : prix et stock relus à chaque affichage (jamais ceux
 * mémorisés dans le cookie). Un produit retiré de la vente ou épuisé est enlevé du panier,
 * et la liste des produits retirés est renvoyée pour en informer l'acheteur.
 */
export default function usePanier() {
    const cartItems = useSelector(({ ecomerce }) => ecomerce.cartItems) || [];
    const { loading, error, products, meta, getStrapiProducts } = useGetProducts();
    const { remplacer } = useEcomerce();
    const retires = useRef([]);
    const cle = cartItems.map((i) => i.id).join(',');

    useEffect(() => {
        if (cle) getStrapiProducts({ pagination: { pageSize: 48 }, filters: { id: { $in: cle.split(',') } } });
    }, [cle, getStrapiProducts]);

    const lignes = useMemo(() => {
        if (!cle) return [];
        return cartItems
            .map((item) => {
                const p = products.find((x) => x.id === item.id);
                if (!p) return null;
                const rdv = p.zy_type === 'service' && p.zy_service?.rdv;
                const max = rdv ? 1 : typeof p.stock_level === 'number' ? p.stock_level : Infinity;
                const quantite = Math.max(1, Math.min(item.quantity || 1, max));
                // Service sur rendez-vous : le créneau réservé suit la ligne jusqu'à la commande.
                const creneau = rdv ? { rendez_vous_id: item.rendez_vous_id || null, creneau: item.creneau || null } : {};
                return { ...p, ...creneau, quantity: quantite, max, total: Math.round(p.price * quantite * 100) / 100 };
            })
            .filter(Boolean);
    }, [cartItems, products, cle]);

    // Nettoyage : uniquement après une réponse réussie du catalogue pour CE panier
    // (meta présent), jamais sur une panne réseau ni avant la première réponse.
    useEffect(() => {
        if (loading || error || !cle || !meta) return;
        const demandes = cle.split(',');
        const disponibles = new Set(products.filter((p) => !p.is_out_of_stock).map((p) => p.id));
        const aRetirer = cartItems.filter((i) => demandes.includes(i.id) && !disponibles.has(i.id));
        if (!aRetirer.length) return;
        retires.current = aRetirer.map((i) => products.find((p) => p.id === i.id)?.title || 'Un produit');
        remplacer(cartItems.filter((i) => !aRetirer.some((r) => r.id === i.id)), 'cart');
    }, [loading, error, meta]); // eslint-disable-line react-hooks/exhaustive-deps

    const sousTotal = Math.round(lignes.reduce((s, l) => s + l.total, 0) * 100) / 100;
    const nombreArticles = lignes.reduce((s, l) => s + l.quantity, 0);
    return {
        chargement: Boolean(cle) && loading,
        erreur: error,
        vide: !cle,
        lignes: lignes.filter((l) => !l.is_out_of_stock),
        // Quantité bornée au stock : remplacer(...) pour corriger une quantité devenue trop haute.
        sousTotal,
        nombreArticles,
        retires: retires.current,
    };
}
