'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { Form, Input, Alert } from 'antd';
import { useDispatch } from 'react-redux';
import { useRouter, useSearchParams } from 'next/navigation';
import { compteCharge } from '~/redux/features/userSlide';
import { connexion, messageErreur } from '~/zayado/compte';
import { LIENS_APP } from '~/zayado/config';
import SsoBoutons from '~/components/partials/account/SsoBoutons';

/** Retour sûr après connexion : uniquement une page de ce site (jamais une adresse externe). */
export function retourInterne(valeur) {
    return valeur && /^\/(?!\/)/.test(valeur) ? valeur : '/';
}

export default function Login() {
    const dispatch = useDispatch();
    const router = useRouter();
    const params = useSearchParams();
    const [envoi, setEnvoi] = useState(false);
    const [erreur, setErreur] = useState('');
    const suite = retourInterne(params.get('next'));

    async function onFinish({ email, password }) {
        setEnvoi(true);
        setErreur('');
        try {
            dispatch(compteCharge(await connexion(email, password)));
            router.push(suite);
        } catch (e) {
            setErreur(messageErreur(e, 'Connexion impossible. Réessayez.'));
        } finally {
            setEnvoi(false);
        }
    }

    return (
        <div className="ps-my-account">
            <div className="container">
                <Form className="ps-form--account" onFinish={onFinish} requiredMark={false} data-testid="mp-login">
                    <ul className="ps-tab-list">
                        <li className="active">
                            <Link href="/account/login">Connexion</Link>
                        </li>
                        <li>
                            <Link href={`/account/register${suite !== '/' ? `?next=${encodeURIComponent(suite)}` : ''}`}>
                                Inscription
                            </Link>
                        </li>
                    </ul>
                    <div className="ps-tab active" id="sign-in">
                        <div className="ps-form__content">
                            <h5>Connectez-vous à votre compte Zayado</h5>
                            {erreur && <Alert type="error" showIcon message={erreur} className="mb-4" role="alert" />}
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
                            <div className="form-group form-forgot">
                                <Form.Item name="password" rules={[{ required: true, message: 'Saisissez votre mot de passe.' }]}>
                                    <Input.Password className="form-control" autoComplete="current-password" placeholder="Mot de passe" aria-label="Mot de passe" />
                                </Form.Item>
                                <a href={LIENS_APP.motDePasseOublie} className="zy-lien-oubli">Mot de passe oublié ?</a>
                            </div>
                            <div className="form-group submit">
                                <button type="submit" className="ps-btn ps-btn--fullwidth" disabled={envoi}>
                                    {envoi ? 'Connexion…' : 'Se connecter'}
                                </button>
                            </div>
                            <SsoBoutons suite={suite} />
                        </div>
                        <div className="ps-form__footer">
                            <p>
                                Vous n'avez pas encore de compte ?{' '}
                                <Link href="/account/register">Créer un compte</Link>
                            </p>
                            <p className="zy-note">
                                Un seul compte Zayado pour la Marketplace, l'application, l'espace Entreprise et
                                l'administration.
                            </p>
                        </div>
                    </div>
                </Form>
            </div>
        </div>
    );
}
