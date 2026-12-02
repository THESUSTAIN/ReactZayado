'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { Form, Input, Alert, Checkbox } from 'antd';
import { useDispatch } from 'react-redux';
import { useRouter, useSearchParams } from 'next/navigation';
import { compteCharge } from '~/redux/features/userSlide';
import { inscription, messageErreur } from '~/zayado/compte';
import { LIENS_APP } from '~/zayado/config';
import { retourInterne } from '~/components/partials/account/Login';

export default function Register() {
    const dispatch = useDispatch();
    const router = useRouter();
    const params = useSearchParams();
    const [envoi, setEnvoi] = useState(false);
    const [erreur, setErreur] = useState(null);
    const suite = retourInterne(params.get('next'));

    async function onFinish({ email, password }) {
        setEnvoi(true);
        setErreur(null);
        try {
            dispatch(compteCharge(await inscription(email, password)));
            router.push(suite);
        } catch (e) {
            setErreur({ texte: messageErreur(e, 'Inscription impossible. Réessayez.'), existe: e?.response?.status === 409 });
        } finally {
            setEnvoi(false);
        }
    }

    return (
        <div className="ps-my-account">
            <div className="container">
                <Form className="ps-form--account" onFinish={onFinish} requiredMark={false} data-testid="mp-register">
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
                            <div className="form-group submit">
                                <button type="submit" className="ps-btn ps-btn--fullwidth" disabled={envoi}>
                                    {envoi ? 'Création du compte…' : 'Créer mon compte'}
                                </button>
                            </div>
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
