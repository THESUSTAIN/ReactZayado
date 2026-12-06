'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Checkbox, Form, Input, Spin } from 'antd';
import EspaceCompte from '~/zayado/EspaceCompte';
import usePanier from '~/zayado/usePanier';
import { configuration, creerCommande, estimerFrais } from '~/zayado/commandes';
import { messageErreur } from '~/zayado/compte';
import BandeauVerification from '~/zayado/VerificationEmail';
import { LIENS_APP } from '~/zayado/config';
import { prix } from '~/zayado/format';
import { getStrapiImageURL } from '~/services/strapiServices/image/getStrapiImageService';

const CLE_ADRESSE = 'zy_marketplace_adresse';

/** Commande : adresse de livraison, récapitulatif par boutique, paiement chez le fournisseur actif. */
export default function Checkout() {
    const router = useRouter();
    const [form] = Form.useForm();
    const { chargement, lignes, sousTotal, vide } = usePanier();
    const [conf, setConf] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    const [erreur, setErreur] = useState(null);

    useEffect(() => {
        configuration().then(setConf).catch(() => setConf({ frais_port: 0, franco: null }));
        try {
            const a = JSON.parse(window.localStorage.getItem(CLE_ADRESSE) || 'null');
            if (a) form.setFieldsValue(a);
        } catch {
            /* rien de mémorisé */
        }
    }, [form]);

    const boutiques = useMemo(() => {
        const g = {};
        lignes.forEach((l) => {
            const k = l.product_store?.slug || '?';
            (g[k] = g[k] || { nom: l.product_store?.title || 'Boutique', lignes: [] }).lignes.push(l);
        });
        return Object.values(g);
    }, [lignes]);
    const frais = estimerFrais(lignes, conf);

    async function payer(valeurs) {
        const { cgv, memoriser, ...adresse } = valeurs;
        setEnvoi(true);
        setErreur(null);
        try {
            if (memoriser) window.localStorage.setItem(CLE_ADRESSE, JSON.stringify(adresse));
            else window.localStorage.removeItem(CLE_ADRESSE);
        } catch {
            /* stockage indisponible */
        }
        try {
            const r = await creerCommande(lignes, adresse);
            // Page de paiement du fournisseur (Mollie ou Stripe) ; en local sans clé : retour direct.
            if (/^https:\/\//.test(r.checkoutUrl) || r.simulation) window.location.assign(r.checkoutUrl);
            else router.push(`/account/payment-success?commande=${r.commande.id}`);
        } catch (e) {
            const d = e?.response?.data?.detail;
            setErreur({
                texte: typeof d === 'object' && d?.message ? d.message : messageErreur(e, 'La commande n\'a pas pu être créée.'),
                problemes: d?.problemes || [],
            });
            setEnvoi(false);
        }
    }

    if (chargement) {
        return (
            <EspaceCompte>
                <div className="text-center py-5">
                    <Spin />
                </div>
            </EspaceCompte>
        );
    }
    if (vide || !lignes.length) {
        return (
            <EspaceCompte>
                <div className="zy-vide">
                    <h3>Votre panier est vide</h3>
                    <Link className="ps-btn" href="/shop">
                        Découvrir les produits
                    </Link>
                </div>
            </EspaceCompte>
        );
    }

    const titre = (l) => lignes.find((x) => x.id === l.produit_id)?.title || 'Un produit';
    return (
        <EspaceCompte>
            <div className="ps-checkout">
                <div className="ps-section__header">
                    <h1 className="zy-titre-page">Finaliser ma commande</h1>
                </div>
                <BandeauVerification action="passer votre commande" />
                {erreur && (
                    <Alert
                        type="error"
                        showIcon
                        role="alert"
                        className="mb-4"
                        message={erreur.texte}
                        description={
                            erreur.problemes.length ? (
                                <ul className="mb-0">
                                    {erreur.problemes.map((p) => (
                                        <li key={p.produit_id}>
                                            {titre(p)} : {p.motif}
                                            {/cr[ée]neau/i.test(p.motif || '') && (
                                                <> <a href={`/product/${p.produit_id}#creneaux`}>Choisir un créneau</a></>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            ) : null
                        }
                    />
                )}
                <Form form={form} layout="vertical" requiredMark={false} onFinish={payer} className="ps-form--checkout" data-testid="mp-checkout">
                    <div className="row">
                        <div className="col-xl-7 col-lg-7 col-md-12">
                            <h3 className="ps-form__heading">Adresse de livraison</h3>
                            <Form.Item name="nom" label="Nom et prénom" rules={[{ required: true, min: 2, message: 'Indiquez le nom du destinataire.' }]}>
                                <Input autoComplete="name" />
                            </Form.Item>
                            <Form.Item name="adresse" label="Adresse" rules={[{ required: true, min: 3, message: "Indiquez l'adresse." }]}>
                                <Input autoComplete="address-line1" />
                            </Form.Item>
                            <Form.Item name="complement" label="Complément (facultatif)">
                                <Input autoComplete="address-line2" />
                            </Form.Item>
                            <div className="row">
                                <div className="col-sm-4">
                                    <Form.Item name="code_postal" label="Code postal" rules={[{ required: true, message: 'Code postal requis.' }]}>
                                        <Input autoComplete="postal-code" />
                                    </Form.Item>
                                </div>
                                <div className="col-sm-8">
                                    <Form.Item name="ville" label="Ville" rules={[{ required: true, message: 'Ville requise.' }]}>
                                        <Input autoComplete="address-level2" />
                                    </Form.Item>
                                </div>
                            </div>
                            <div className="row">
                                <div className="col-sm-6">
                                    <Form.Item name="pays" label="Pays" initialValue="France" rules={[{ required: true, message: 'Pays requis.' }]}>
                                        <Input autoComplete="country-name" />
                                    </Form.Item>
                                </div>
                                <div className="col-sm-6">
                                    <Form.Item name="telephone" label="Téléphone (pour le transporteur)">
                                        <Input type="tel" autoComplete="tel" />
                                    </Form.Item>
                                </div>
                            </div>
                            <Form.Item name="memoriser" valuePropName="checked" initialValue={true}>
                                <Checkbox>Mémoriser cette adresse sur cet appareil</Checkbox>
                            </Form.Item>
                            <p className="zy-note">
                                Votre adresse est transmise uniquement aux boutiques de cette commande, pour l'expédition.
                            </p>
                        </div>
                        <div className="col-xl-5 col-lg-5 col-md-12">
                            <div className="ps-block--checkout-order zy-recap">
                                <h3>Ma commande</h3>
                                {boutiques.map((b) => (
                                    <div className="zy-recap__boutique" key={b.nom}>
                                        <p className="zy-recap__nom">Vendu par {b.nom}</p>
                                        {b.lignes.map((l) => (
                                            <div className="zy-recap__ligne" key={l.id}>
                                                <img src={getStrapiImageURL(l.thumbnail)} alt="" width="48" height="48" />
                                                <span>
                                                    {l.title} <small>× {l.quantity}</small>
                                                    {l.creneau && <small className="zy-recap__creneau" data-testid="mp-checkout-creneau">Rendez-vous le {l.creneau}</small>}
                                                </span>
                                                <strong>{prix(l.total)}</strong>
                                            </div>
                                        ))}
                                    </div>
                                ))}
                                <p className="zy-recap__total">
                                    Sous-total <span>{prix(sousTotal)}</span>
                                </p>
                                <p className="zy-recap__total">
                                    Livraison <span>{frais ? prix(frais) : 'Offerte'}</span>
                                </p>
                                <p className="zy-recap__total zy-recap__total--grand">
                                    Total <span>{prix(sousTotal + frais)}</span>
                                </p>
                                <Form.Item
                                    name="cgv"
                                    valuePropName="checked"
                                    rules={[{ validator: (_, v) => (v ? Promise.resolve() : Promise.reject(new Error('Vous devez accepter les conditions générales de vente.'))) }]}>
                                    <Checkbox data-testid="mp-checkout-cgv">
                                        J'accepte les{' '}
                                        <a href={LIENS_APP.cgv} target="_blank" rel="noreferrer">
                                            conditions générales de vente
                                        </a>
                                        .
                                    </Checkbox>
                                </Form.Item>
                                <button type="submit" className="ps-btn ps-btn--fullwidth" disabled={envoi} data-testid="mp-payer">
                                    {envoi ? 'Redirection vers le paiement…' : `Payer ${prix(sousTotal + frais)}`}
                                </button>
                                <p className="zy-note mt-3">
                                    Paiement sécurisé sur la page de notre prestataire de paiement. Le montant final est
                                    recalculé par Zayado au moment de la commande.
                                </p>
                            </div>
                        </div>
                    </div>
                </Form>
            </div>
        </EspaceCompte>
    );
}
