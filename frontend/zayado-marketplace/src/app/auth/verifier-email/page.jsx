'use client';
/**
 * /auth/verifier-email#jeton=… : lien reçu par e-mail après une inscription par mot de passe.
 * Le jeton est dans le fragment (#) : jamais envoyé au serveur web ni dans les journaux ; il est effacé de l'adresse.
 * Le lien confirme l'adresse, il n'ouvre pas de session.
 */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import { Spin } from 'antd';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import { compteCharge } from '~/redux/features/userSlide';
import { confirmerEmail, jetonPresent, messageErreur, moi } from '~/zayado/compte';

export default function VerifierEmail() {
    const dispatch = useDispatch();
    const [etat, setEtat] = useState({ fini: false, email: '', erreur: '' });
    const fait = useRef(false);

    useEffect(() => {
        if (fait.current) return;
        fait.current = true;
        const jeton = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('jeton');
        window.history.replaceState(null, '', '/auth/verifier-email');
        if (!jeton) {
            setEtat({ fini: true, email: '', erreur: 'Lien de confirmation incomplet. Ouvrez le lien reçu par e-mail.' });
            return;
        }
        confirmerEmail(jeton)
            .then(async (r) => {
                if (jetonPresent()) dispatch(compteCharge(await moi()));
                setEtat({ fini: true, email: r.email, erreur: '' });
            })
            .catch((e) => setEtat({ fini: true, email: '', erreur: messageErreur(e, 'Confirmation impossible. Réessayez.') }));
    }, [dispatch]);

    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="container zy-auth-etat" data-testid="mp-verifier-email">
                {!etat.fini ? (
                    <>
                        <Spin />
                        <p>Confirmation de votre adresse e-mail…</p>
                    </>
                ) : etat.erreur ? (
                    <>
                        <h2>Confirmation impossible</h2>
                        <p role="alert">{etat.erreur}</p>
                        <Link className="ps-btn" href="/account/user-information">
                            Mon compte
                        </Link>
                    </>
                ) : (
                    <>
                        <h2>Adresse confirmée</h2>
                        <p>
                            Merci, <strong>{etat.email}</strong> est confirmée. Vous pouvez acheter sur la Marketplace et ouvrir
                            votre boutique.
                        </p>
                        <Link className="ps-btn" href="/">
                            Continuer mes achats
                        </Link>{' '}
                        <Link className="ps-btn ps-btn--outline" href={jetonPresent() ? '/account/user-information' : '/account/login'}>
                            {jetonPresent() ? 'Mon compte' : 'Se connecter'}
                        </Link>
                    </>
                )}
            </div>
        </PageContainer>
    );
}
