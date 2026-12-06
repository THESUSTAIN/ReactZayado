'use client';
import React from 'react';
import Link from 'next/link';
import { Dropdown } from 'antd';
import { useDispatch } from 'react-redux';
import { useRouter } from 'next/navigation';
import { reset } from '~/redux/features/userSlide';
import { deconnexion } from '~/zayado/compte';
import { BoutonEspace, useProfils } from '~/zayado/acces';

const LIENS = [
    { text: 'Mon compte', url: '/account/user-information' },
    { text: 'Mes commandes', url: '/account/orders' },
    { text: 'Mes favoris', url: '/account/wishlist' },
    { text: 'Comparateur', url: '/account/compare' },
    { text: 'Mon panier', url: '/account/shopping-cart' },
];

const AccountQuickLinksMobile = () => {
    const dispatch = useDispatch();
    const router = useRouter();
    const { tableauxDeBord = [] } = useProfils();
    // Bascule de profil (mêmes tableaux de bord que sur ordinateur), seulement si le compte en a plusieurs.
    const profils =
        tableauxDeBord.length > 1
            ? tableauxDeBord
                  .filter((t) => t.espace !== 'marketplace')
                  .map((t) => ({
                      key: `profil-${t.profil}`,
                      label: (
                          <BoutonEspace espace={t.espace} chemin={t.chemin} className="">
                              {`Tableau de bord ${t.libelle.toLowerCase()}`}
                          </BoutonEspace>
                      ),
                  }))
            : [];
    const items = [
        ...LIENS.map((l) => ({ key: l.url, label: <Link href={l.url}>{l.text}</Link> })),
        ...profils,
        {
            key: 'deconnexion',
            label: (
                <a
                    href="#"
                    onClick={(e) => {
                        e.preventDefault();
                        deconnexion();
                        dispatch(reset());
                        router.push('/');
                    }}>
                    Se déconnecter
                </a>
            ),
        },
    ];
    return (
        <Dropdown menu={{ items }} placement="bottomLeft">
            <a href="#" className="header__extra ps-user--mobile" aria-label="Mon compte" onClick={(e) => e.preventDefault()}>
                <i className="icon-user" />
            </a>
        </Dropdown>
    );
};

export default AccountQuickLinksMobile;
