'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Form, Input, Alert } from 'antd';
import { useDispatch } from 'react-redux';
import { useRouter, useSearchParams } from 'next/navigation';
import { compteCharge } from '~/redux/features/userSlide';
import { connexion, demanderLienMagique, fournisseursSso, messageErreur } from '~/zayado/compte';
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
    // Méthodes activées dans Zayado Admin › Configuration des SSO (le serveur refuse les autres de toute façon).
    const [methodes, setMethodes] = useState({});
    const [lien, setLien] = useState({ ouvert: false, email: '', envoi: false, envoye: false, duree: 15 });
    useEffect(() => {
        let actif = true;
        fournisseursSso().then((d) => actif && setMethodes(d));
        return () => {
            actif = false;
        };
    }, []);
    const mdp = methodes.mot_de_passe !== false;

    async function envoyerLien(e) {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lien.email.trim())) {
            setErreur('Saisissez une adresse e-mail valide.');
            return;
        }
        setErreur('');
        setLien((l) => ({ ...l, envoi: true }));
        try {
            const r = await demanderLienMagique(lien.email, suite);
            setLien((l) => ({ ...l, envoi: false, envoye: true, duree: (r && r.duree_minutes) || l.duree }));
        } catch (err) {
            setLien((l) => ({ ...l, envoi: false }));
            setErreur(messageErreur(err, "Impossible d'envoyer le lien pour le moment. Réessayez."));
        }
    }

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
                                </>
                            )}
                            {methodes.lien_magique &&
                                (lien.envoye ? (
                                    <Alert
                                        type="success"
                                        showIcon
                                        className="mb-3"
                                        data-testid="mp-lien-envoye"
                                        message="Vérifiez votre boîte de réception"
                                        description={`Si un compte est associé à ${lien.email.trim()}, un lien de connexion valable ${lien.duree} minutes vient de lui être envoyé.`}
                                    />
                                ) : lien.ouvert ? (
                                    <div className="zy-lien-magique" data-testid="mp-lien-magique">
                                        <label htmlFor="mp-lien-email" className="zy-note">Recevoir un lien de connexion par e-mail</label>
                                        <input
                                            id="mp-lien-email"
                                            className="form-control"
                                            type="email"
                                            autoComplete="email"
                                            placeholder="Adresse e-mail"
                                            value={lien.email}
                                            onChange={(e) => setLien((l) => ({ ...l, email: e.target.value }))}
                                        />
                                        <button type="button" className="ps-btn ps-btn--outline ps-btn--fullwidth mt-2" onClick={envoyerLien} disabled={lien.envoi}>
                                            {lien.envoi ? 'Envoi…' : 'Envoyer le lien'}
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        className="ps-btn ps-btn--outline ps-btn--fullwidth"
                                        onClick={() => setLien((l) => ({ ...l, ouvert: true }))}
                                        data-testid="mp-lien-ouvrir">
                                        Recevoir un lien de connexion par e-mail
                                    </button>
                                ))}
                            <SsoBoutons suite={suite} dispo={methodes} />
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
