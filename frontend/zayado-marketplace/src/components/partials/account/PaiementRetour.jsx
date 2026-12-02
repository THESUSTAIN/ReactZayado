'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSelector } from 'react-redux';
import { Alert, Spin } from 'antd';
import EspaceCompte from '~/zayado/EspaceCompte';
import DetailCommande from '~/zayado/DetailCommande';
import useEcomerce from '~/hooks/useEcomerce';
import { maCommande } from '~/zayado/commandes';

const EN_ATTENTE = ['pending', 'open'];

/** Retour du paiement : relit le paiement chez le fournisseur jusqu'à un statut définitif. */
export default function PaiementRetour() {
    const id = useSearchParams().get('commande');
    const { isLoggedIn } = useSelector(({ user }) => user);
    const { remplacer } = useEcomerce();
    const [commande, setCommande] = useState(null);
    const [erreur, setErreur] = useState('');
    const panierVide = useRef(false);

    useEffect(() => {
        if (!id || !isLoggedIn) return;
        let actif = true;
        let essais = 0;
        async function relire() {
            try {
                const c = await maCommande(id, true);
                if (!actif) return;
                setCommande(c);
                if (c.statut === 'paid' && !panierVide.current) {
                    // Payé : le panier de l'appareil est vidé des produits achetés.
                    panierVide.current = true;
                    remplacer([], 'cart');
                }
                if (EN_ATTENTE.includes(c.statut) && essais++ < 15) setTimeout(relire, 2000);
            } catch (e) {
                if (actif) setErreur(e?.response?.status === 404 ? 'Commande introuvable.' : "Impossible de vérifier le paiement pour l'instant.");
            }
        }
        relire();
        return () => {
            actif = false;
        };
    }, [id, isLoggedIn]); // eslint-disable-line react-hooks/exhaustive-deps

    let contenu;
    if (erreur) contenu = <Alert type="error" showIcon message={erreur} />;
    else if (!commande)
        contenu = (
            <div className="text-center py-5" aria-busy="true">
                <Spin />
                <p className="mt-3">Vérification du paiement…</p>
            </div>
        );
    else if (commande.statut === 'paid')
        contenu = (
            <>
                <Alert type="success" showIcon className="mb-4" message="Merci ! Votre commande est confirmée." description="Un e-mail de confirmation vous a été envoyé. Les boutiques préparent votre colis." />
                <DetailCommande commande={commande} />
            </>
        );
    else if (EN_ATTENTE.includes(commande.statut))
        contenu = (
            <Alert
                type="info"
                showIcon
                message="Paiement en cours de confirmation"
                description={
                    <>
                        La confirmation peut prendre quelques instants. Vous la retrouverez dans <Link href={`/account/orders/${commande.id}`}>le suivi de votre commande</Link>.
                    </>
                }
            />
        );
    else
        contenu = (
            <Alert
                type="warning"
                showIcon
                message={commande.statut_libelle}
                description={
                    <>
                        Aucun montant n'a été débité pour cette commande. Votre panier est conservé :{' '}
                        <Link href="/account/shopping-cart">reprendre ma commande</Link>.
                    </>
                }
            />
        );

    return (
        <EspaceCompte>
            <h1 className="zy-titre-page">Ma commande</h1>
            {contenu}
        </EspaceCompte>
    );
}
