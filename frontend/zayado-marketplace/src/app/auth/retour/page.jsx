'use client';
/**
 * /auth/retour#code=…&suite=… : arrivée depuis une autre application Zayado (ou après Google / Facebook)
 * avec un code à usage unique (60 s). Le code est dans le fragment (#) : jamais envoyé au serveur dans
 * l'adresse, ni dans les journaux. Il est échangé contre le jeton de ce domaine, puis effacé de l'historique.
 */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import { useRouter } from 'next/navigation';
import { Spin } from 'antd';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import { compteCharge } from '~/redux/features/userSlide';
import { messageErreur, moi, recevoirTransfert } from '~/zayado/compte';
import { retourInterne } from '~/components/partials/account/Login';
import { urlConnexionZayado } from '~/zayado/acces';

export default function RetourZayado() {
    const dispatch = useDispatch();
    const router = useRouter();
    const [erreur, setErreur] = useState('');
    const fait = useRef(false); // mode strict : le code ne doit être consommé qu'une fois

    useEffect(() => {
        if (fait.current) return;
        fait.current = true;
        const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        window.history.replaceState(null, '', '/auth/retour');
        const code = params.get('code');
        const suite = retourInterne(params.get('suite'));
        if (!code) {
            router.replace('/account/login');
            return;
        }
        recevoirTransfert(code)
            .then(() => moi())
            .then((c) => {
                dispatch(compteCharge(c));
                router.replace(suite);
            })
            .catch((e) => setErreur(messageErreur(e, 'Connexion impossible. Réessayez.')));
    }, [dispatch, router]);

    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="container zy-auth-etat" data-testid="mp-auth-retour">
                {erreur ? (
                    <>
                        <h2>Connexion interrompue</h2>
                        <p role="alert">{erreur}</p>
                        <a className="ps-btn" href={urlConnexionZayado('/')}>
                            Se reconnecter avec Zayado
                        </a>{' '}
                        <Link className="ps-btn ps-btn--outline" href="/account/login">
                            Autres moyens de connexion
                        </Link>
                    </>
                ) : (
                    <>
                        <Spin />
                        <p>Connexion à votre compte Zayado…</p>
                    </>
                )}
            </div>
        </PageContainer>
    );
}
