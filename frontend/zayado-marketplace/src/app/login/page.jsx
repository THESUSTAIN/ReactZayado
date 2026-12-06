'use client';
/**
 * /login?token=…&next=… : arrivée depuis le lien de connexion reçu par e-mail (lien magique, 15 min, usage unique).
 * Le jeton est consommé une fois, effacé de l'adresse, puis la session s'ouvre sur ce domaine.
 * Sans jeton : la page de connexion de la Marketplace.
 */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import { useRouter } from 'next/navigation';
import { Spin } from 'antd';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import { compteCharge } from '~/redux/features/userSlide';
import { connexionParLien, messageErreur } from '~/zayado/compte';
import { retourInterne } from '~/components/partials/account/Login';

export default function ConnexionParLien() {
    const dispatch = useDispatch();
    const router = useRouter();
    const [erreur, setErreur] = useState('');
    const fait = useRef(false); // mode strict : le jeton ne doit être consommé qu'une fois

    useEffect(() => {
        if (fait.current) return;
        fait.current = true;
        const params = new URLSearchParams(window.location.search);
        const jeton = params.get('token');
        const suite = retourInterne(params.get('next'));
        window.history.replaceState(null, '', '/login');
        if (!jeton) {
            router.replace('/account/login');
            return;
        }
        connexionParLien(jeton)
            .then((c) => {
                if (!c) throw new Error('session');
                dispatch(compteCharge(c));
                router.replace(suite);
            })
            .catch((e) => setErreur(messageErreur(e, 'Ce lien est invalide ou a expiré. Demandez-en un nouveau.')));
    }, [dispatch, router]);

    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="container zy-auth-etat" data-testid="mp-connexion-lien">
                {erreur ? (
                    <>
                        <h2>Lien de connexion inutilisable</h2>
                        <p role="alert">{erreur}</p>
                        <Link className="ps-btn" href="/account/login">
                            Retour à la connexion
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
