'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Form, Input, Alert, Checkbox, Radio } from 'antd';
import { useDispatch } from 'react-redux';
import { useRouter, useSearchParams } from 'next/navigation';
import { compteCharge } from '~/redux/features/userSlide';
import { fournisseursSso, inscription, messageErreur } from '~/zayado/compte';
import { LIENS_APP } from '~/zayado/config';
import { retourInterne } from '~/components/partials/account/Login';
import SsoBoutons from '~/components/partials/account/SsoBoutons';

export default function Register() {
    const dispatch = useDispatch();
    const router = useRouter();
    const params = useSearchParams();
    const [envoi, setEnvoi] = useState(false);
    const [erreur, setErreur] = useState(null);
    const suite = retourInterne(params.get('next'));
    const [form] = Form.useForm();
    const profil = Form.useWatch('profil', form) || (params.get('profil') === 'vendeur' ? 'vendeur' : 'client');
    const consentement = Boolean(Form.useWatch('consentement', form));
    // Méthodes activées dans Zayado Admin › Configuration des SSO (le serveur refuse les autres de toute façon).
    const [methodes, setMethodes] = useState({});
    useEffect(() => {
        let actif = true;
        fournisseursSso().then((d) => actif && setMethodes(d));
        return () => {
            actif = false;
        };
    }, []);
    const mdp = methodes.mot_de_passe !== false;

    async function onFinish({ email, password, profil: choix }) {
        setEnvoi(true);
        setErreur(null);
        try {
            dispatch(compteCharge(await inscription(email, password)));
            // VENDEUR : onboarding complet (boutique, coordonnées, contrat) ; le profil CLIENT est créé dans tous les cas.
            router.push(choix === 'vendeur' ? '/vendor/onboarding' : suite);
        } catch (e) {
            setErreur({ texte: messageErreur(e, 'Inscription impossible. Réessayez.'), existe: e?.response?.status === 409 });
        } finally {
            setEnvoi(false);
        }
    }

    return (
        <div className="ps-my-account">
            <div className="container">
                <Form
                    form={form}
                    className="ps-form--account"
                    onFinish={onFinish}
                    requiredMark={false}
                    initialValues={{ profil: params.get('profil') === 'vendeur' ? 'vendeur' : 'client' }}
                    data-testid="mp-register">
                    <ul className="ps-tab-list">
                        <li>
                            <Link href="/account/login">Connexion</Link>
                        </li>
                        <li className="active">
                            <Link href="/account/register">Inscription</Link>
                        </li>
                    </ul>
                    <div className="ps-tab active" id="register">
                        <div className="ps-form__content">
                            <h5>Créez votre compte Zayado</h5>
                            {erreur && (
                                <Alert
                                    type="error"
                                    showIcon
                                    role="alert"
                                    className="mb-4"
                                    message={erreur.texte}
                                    description={erreur.existe ? <Link href="/account/login">Se connecter avec ce compte</Link> : null}
                                />
                            )}
                            <Form.Item name="profil" label="Je souhaite" className="zy-choix-profil">
                                <Radio.Group data-testid="mp-register-profil">
                                    <Radio value="client">Acheter sur la Marketplace</Radio>
                                    <Radio value="vendeur">Acheter et vendre mes produits</Radio>
                                </Radio.Group>
                            </Form.Item>
                            {profil === 'vendeur' && (
                                <p className="zy-note mb-3">
                                    Après la création du compte, vous présentez votre boutique. Elle est ouverte dès la
                                    validation par l'équipe Zayado ; vous pouvez acheter en attendant.
                                </p>
                            )}
                            {mdp && (
                                <>
                            <div className="form-group">
                                <Form.Item
                                    name="email"
                                    rules={[
                                        { required: true, message: 'Saisissez votre adresse e-mail.' },
                                        { type: 'email', message: 'Adresse e-mail invalide.' },
                                    ]}>
                                    <Input className="form-control" type="email" autoComplete="email" placeholder="Adresse e-mail" aria-label="Adresse e-mail" />
                                </Form.Item>
                            </div>
                            <div className="form-group">
                                <Form.Item
                                    name="password"
                                    hasFeedback
                                    rules={[
                                        { required: true, message: 'Choisissez un mot de passe.' },
                                        { min: 8, message: 'Au moins 8 caractères.' },
                                        { max: 200, message: '200 caractères maximum.' },
                                    ]}>
                                    <Input.Password className="form-control" autoComplete="new-password" placeholder="Mot de passe (8 caractères minimum)" aria-label="Mot de passe" />
                                </Form.Item>
                            </div>
                            <div className="form-group">
                                <Form.Item
                                    name="confirmation"
                                    dependencies={['password']}
                                    hasFeedback
                                    rules={[
                                        { required: true, message: 'Confirmez votre mot de passe.' },
                                        ({ getFieldValue }) => ({
                                            validator: (_, v) =>
                                                !v || getFieldValue('password') === v
                                                    ? Promise.resolve()
                                                    : Promise.reject(new Error('Les deux mots de passe ne sont pas identiques.')),
                                        }),
                                    ]}>
                                    <Input.Password className="form-control" autoComplete="new-password" placeholder="Confirmation du mot de passe" aria-label="Confirmation du mot de passe" />
                                </Form.Item>
                            </div>
                                </>
                            )}
                            <Form.Item
                                name="consentement"
                                valuePropName="checked"
                                rules={[
                                    {
                                        validator: (_, v) =>
                                            v ? Promise.resolve() : Promise.reject(new Error("Vous devez accepter la politique de confidentialité et les conditions d'utilisation.")),
                                    },
                                ]}>
                                <Checkbox data-testid="mp-register-consentement">
                                    J'accepte la{' '}
                                    <a href={LIENS_APP.confidentialite} target="_blank" rel="noreferrer">politique de confidentialité</a>{' '}
                                    et les{' '}
                                    <a href={LIENS_APP.conditions} target="_blank" rel="noreferrer">conditions d'utilisation</a>.
                                </Checkbox>
                            </Form.Item>
                            {mdp ? (
                                <div className="form-group submit">
                                    <button type="submit" className="ps-btn ps-btn--fullwidth" disabled={envoi}>
                                        {envoi ? 'Création du compte…' : 'Créer mon compte'}
                                    </button>
                                </div>
                            ) : (
                                <p className="zy-note mb-3" data-testid="mp-register-sans-mdp">
                                    L'inscription par e-mail et mot de passe n'est pas proposée pour le moment : choisissez un moyen ci-dessous.
                                </p>
                            )}
                            <SsoBoutons suite={profil === 'vendeur' ? '/vendor/onboarding' : suite} profil={profil} consentement={consentement} dispo={methodes} />
                        </div>
                        <div className="ps-form__footer">
                            <p>
                                Vous avez déjà un compte ? <Link href="/account/login">Se connecter</Link>
                            </p>
                        </div>
                    </div>
                </Form>
            </div>
        </div>
    );
}
