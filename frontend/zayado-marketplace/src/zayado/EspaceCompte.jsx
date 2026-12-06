'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { Spin } from 'antd';
import { reset } from '~/redux/features/userSlide';
import { deconnexion } from '~/zayado/compte';
import { SelecteurProfil } from '~/zayado/acces';

const LIENS = [
    { text: 'Tableau de bord', url: '/espace-client', icon: 'icon-home' },
    { text: 'Mon profil', url: '/account/user-information', icon: 'icon-user' },
    { text: 'Mes commandes', url: '/account/orders', icon: 'icon-papers' },
    { text: 'Mes rendez-vous', url: '/account/appointments', icon: 'icon-calendar-full' },
    { text: 'Mes messages', url: '/account/messages', icon: 'icon-bubble' },
    { text: 'Mon panier', url: '/account/shopping-cart', icon: 'icon-bag2' },
    { text: 'Mes favoris', url: '/account/wishlist', icon: 'icon-heart' },
    { text: 'Comparateur', url: '/account/compare', icon: 'icon-chart-bars' },
];

/** Cadre des pages « Mon compte » (barre latérale Martfury) ; exige une session valide. */
export default function EspaceCompte({ children }) {
    const { isLoggedIn, verifie, email, tableauxDeBord = [] } = useSelector(({ user }) => user);
    // Vendeur actif : « Ma boutique » est remplacée par le lien vers son espace vendeur (bascule de profil, plus bas).
    const vendeurActif = tableauxDeBord.some((t) => t.profil === 'vendeur');
    const router = useRouter();
    const chemin = usePathname();
    const dispatch = useDispatch();

    useEffect(() => {
        if (verifie && !isLoggedIn) router.replace(`/account/login?next=${encodeURIComponent(chemin)}`);
    }, [verifie, isLoggedIn, chemin, router]);

    if (!verifie || !isLoggedIn) {
        return (
            <div className="container py-5 text-center" aria-busy="true">
                <Spin />
            </div>
        );
    }

    function seDeconnecter(e) {
        e.preventDefault();
        deconnexion();
        dispatch(reset());
        router.push('/');
    }

    return (
        <section className="ps-my-account ps-page--account">
            <div className="container">
                <div className="row">
                    <div className="col-lg-3">
                        <div className="ps-section__left">
                            <aside className="ps-widget--account-dashboard">
                                <div className="ps-widget__header">
                                    <span className="zy-avatar" aria-hidden="true">
                                        {(email || '?').charAt(0).toUpperCase()}
                                    </span>
                                    <figure>
                                        <figcaption>Bonjour</figcaption>
                                        <p className="zy-coupe">{email}</p>
                                    </figure>
                                </div>
                                <div className="ps-widget__content">
                                    <ul className="ps-list--user-links">
                                        {[...LIENS, ...(vendeurActif ? [] : [{ text: 'Ma boutique', url: '/vendor/onboarding', icon: 'icon-store' }])].map((l) => (
                                            <li key={l.url} className={chemin === l.url ? 'active' : ''}>
                                                <Link href={l.url}>
                                                    <i className={l.icon} />
                                                    {l.text}
                                                </Link>
                                            </li>
                                        ))}
                                        <li>
                                            <a href="#" onClick={seDeconnecter}>
                                                <i className="icon-power-switch" />
                                                Se déconnecter
                                            </a>
                                        </li>
                                    </ul>
                                    <SelecteurProfil actuel="client" />
                                </div>
                            </aside>
                        </div>
                    </div>
                    <div className="col-lg-9">
                        <div className="ps-page__content">{children}</div>
                    </div>
                </div>
            </div>
        </section>
    );
}
