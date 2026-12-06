'use client';
/**
 * Onboarding VENDEUR (passage CLIENT → VENDEUR sans perdre le profil client) : boutique, coordonnées,
 * contrat. La demande est enregistrée par l'API puis validée par un administrateur de la Marketplace.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import { usePathname, useRouter } from 'next/navigation';
import { Alert, Checkbox, Form, Input, Spin } from 'antd';
import { compteCharge } from '~/redux/features/userSlide';
import { demanderVendeur, messageErreur } from '~/zayado/compte';
import { LIENS_APP } from '~/zayado/config';
import { BoutonEspace, STATUTS_VENDEUR, useProfils } from '~/zayado/acces';
import BandeauVerification from '~/zayado/VerificationEmail';

export default function OnboardingVendeur() {
    const dispatch = useDispatch();
    const router = useRouter();
    const chemin = usePathname();
    const { verifie, isLoggedIn, vendeurStatut, vendeur, boutique, email } = useProfils();
    const [form] = Form.useForm();
    const [envoi, setEnvoi] = useState(false);
    const [erreur, setErreur] = useState('');
    const [modifier, setModifier] = useState(false);

    useEffect(() => {
        if (verifie && !isLoggedIn) router.replace(`/account/register?profil=vendeur&next=${encodeURIComponent(chemin)}`);
    }, [verifie, isLoggedIn, chemin, router]);

    useEffect(() => {
        if (isLoggedIn) form.setFieldsValue({ ...boutique, email_contact: boutique?.email_contact || email, conditions_acceptees: false });
    }, [isLoggedIn, boutique, email, form]);

    if (!verifie || !isLoggedIn) {
        return (
            <div className="container py-5 text-center" aria-busy="true">
                <Spin />
            </div>
        );
    }

    async function envoyer(valeurs) {
        setEnvoi(true);
        setErreur('');
        try {
            dispatch(compteCharge(await demanderVendeur(valeurs)));
            setModifier(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (e) {
            setErreur(messageErreur(e, "La demande n'a pas pu être enregistrée. Réessayez."));
        } finally {
            setEnvoi(false);
        }
    }

    const statut = (
        <div className={`zy-statut-vendeur zy-statut-vendeur--${vendeurStatut}`} data-testid="mp-statut-vendeur">
            <strong>{STATUTS_VENDEUR[vendeurStatut]}</strong>
            {vendeurStatut === 'demande' && (
                <p>
                    Votre boutique « {boutique.nom_boutique} » est en cours de validation par l'équipe Zayado. Vous recevrez
                    une notification dès son ouverture. En attendant, vous pouvez continuer à acheter sur la Marketplace.
                </p>
            )}
            {vendeurStatut === 'actif' && (
                <p>Votre boutique est ouverte : ajoutez vos produits, suivez vos commandes et vos ventes dans votre espace vendeur.</p>
            )}
            {['refuse', 'suspendu'].includes(vendeurStatut) && vendeur?.motif && <p>Motif : {vendeur.motif}</p>}
        </div>
    );

    if (vendeurStatut === 'actif' || vendeurStatut === 'suspendu' || (vendeurStatut === 'demande' && !modifier)) {
        return (
            <div className="container zy-onboarding" data-testid="mp-onboarding">
                <h1 className="zy-titre-page">Mon espace vendeur</h1>
                {statut}
                <div className="zy-onboarding__actions">
                    {vendeurStatut === 'actif' && (
                        <BoutonEspace espace="marketplace" chemin="/espace-vendeur" testid="mp-ouvrir-espace-vendeur">
                            Ouvrir mon espace vendeur
                        </BoutonEspace>
                    )}
                    {vendeurStatut === 'demande' && (
                        <button type="button" className="ps-btn ps-btn--outline" onClick={() => setModifier(true)}>
                            Compléter ma présentation
                        </button>
                    )}
                    <Link className="ps-btn ps-btn--outline" href="/shop">
                        Continuer mes achats
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="container zy-onboarding" data-testid="mp-onboarding">
            <h1 className="zy-titre-page">Ouvrir ma boutique sur Zayado</h1>
            {vendeurStatut !== 'aucun' && statut}
            <BandeauVerification action="envoyer votre demande vendeur" />
            <p>
                Présentez votre activité : ces informations servent à valider votre boutique. Le nom, la présentation et le
                site apparaîtront sur la Marketplace ; vos coordonnées restent privées.
            </p>
            {erreur && <Alert type="error" showIcon message={erreur} className="mb-4" role="alert" />}
            <Form form={form} layout="vertical" onFinish={envoyer} requiredMark="optional" data-testid="mp-onboarding-form">
                <fieldset>
                    <legend>Votre boutique</legend>
                    <Form.Item name="nom_boutique" label="Nom de la boutique" rules={[{ required: true, min: 2, max: 80, message: 'Entre 2 et 80 caractères.' }]}>
                        <Input maxLength={80} />
                    </Form.Item>
                    <Form.Item
                        name="description"
                        label="Présentation (publique)"
                        rules={[{ required: true, min: 20, max: 2000, message: 'Présentez votre activité en 20 caractères au moins.' }]}>
                        <Input.TextArea rows={4} maxLength={2000} showCount />
                    </Form.Item>
                    <Form.Item name="site" label="Site internet" rules={[{ type: 'url', message: 'Adresse commençant par https://' }]}>
                        <Input placeholder="https://" />
                    </Form.Item>
                </fieldset>
                <fieldset>
                    <legend>Coordonnées (privées)</legend>
                    <div className="row">
                        <div className="col-md-6">
                            <Form.Item name="email_contact" label="E-mail de contact" rules={[{ required: true, type: 'email', message: 'E-mail invalide.' }]}>
                                <Input type="email" autoComplete="email" />
                            </Form.Item>
                        </div>
                        <div className="col-md-6">
                            <Form.Item name="telephone" label="Téléphone">
                                <Input autoComplete="tel" />
                            </Form.Item>
                        </div>
                    </div>
                    <Form.Item
                        name="siret"
                        label="SIRET"
                        rules={[{ pattern: /^(\d\s?){14}$/, message: 'Le SIRET comporte 14 chiffres.' }]}>
                        <Input inputMode="numeric" />
                    </Form.Item>
                    <Form.Item name="adresse" label="Adresse" rules={[{ required: true, min: 4, message: 'Adresse requise.' }]}>
                        <Input autoComplete="street-address" />
                    </Form.Item>
                    <div className="row">
                        <div className="col-md-4">
                            <Form.Item name="code_postal" label="Code postal" rules={[{ required: true, min: 4, max: 10, message: 'Code postal requis.' }]}>
                                <Input autoComplete="postal-code" />
                            </Form.Item>
                        </div>
                        <div className="col-md-8">
                            <Form.Item name="ville" label="Ville" rules={[{ required: true, min: 2, message: 'Ville requise.' }]}>
                                <Input autoComplete="address-level2" />
                            </Form.Item>
                        </div>
                    </div>
                </fieldset>
                <Form.Item
                    name="conditions_acceptees"
                    valuePropName="checked"
                    rules={[{ validator: (_, v) => (v ? Promise.resolve() : Promise.reject(new Error('Acceptez le contrat vendeur pour continuer.'))) }]}>
                    <Checkbox data-testid="mp-onboarding-contrat">
                        J'accepte le{' '}
                        <a href={LIENS_APP.contratVendeur} target="_blank" rel="noreferrer">contrat de partenariat vendeur</a> et les{' '}
                        <a href={LIENS_APP.cgv} target="_blank" rel="noreferrer">conditions générales de vente</a>.
                    </Checkbox>
                </Form.Item>
                <button type="submit" className="ps-btn" disabled={envoi} data-testid="mp-onboarding-envoyer">
                    {envoi ? 'Envoi…' : vendeurStatut === 'demande' ? 'Mettre à jour ma demande' : 'Envoyer ma demande'}
                </button>
            </Form>
        </div>
    );
}
