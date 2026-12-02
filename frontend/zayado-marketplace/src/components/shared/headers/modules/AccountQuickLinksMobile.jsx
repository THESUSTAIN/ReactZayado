'use client';
import React from 'react';
import Link from 'next/link';
import { Dropdown } from 'antd';
import { useDispatch } from 'react-redux';
import { useRouter } from 'next/navigation';
import { reset } from '~/redux/features/userSlide';
import { deconnexion } from '~/zayado/compte';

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
    const items = [
        ...LIENS.map((l) => ({ key: l.url, label: <Link href={l.url}>{l.text}</Link> })),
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
