'use client';
import React from 'react';
import Link from 'next/link';
import useMenu from '~/zayado/useMenu';
import { URL_APP } from '~/zayado/config';

/** Menu mobile : même menu que l'en-tête (Paramètres du site, sinon celui du code), sous-menus en retrait. */
const PanelMenu = () => {
    const menu = useMenu();
    return (
        <ul className="menu--mobile-2 zy-menu-mobile">
            {menu.map((l) => (
                <li key={`${l.text}-${l.url}`}>
                    <Link href={l.url}>{l.text}</Link>
                    {l.subMenu?.length ? (
                        <ul className="zy-menu-mobile__sous">
                            {l.subMenu.map((s) => (
                                <li key={`${s.text}-${s.url}`}>
                                    <Link href={s.url}>{s.text}</Link>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </li>
            ))}
            <li>
                <Link href="/recherche">Rechercher sur Zayado</Link>
            </li>
            <li>
                <Link href="/account/user-information">Mon compte</Link>
            </li>
            <li>
                <a href={URL_APP}>Application VisionAct</a>
            </li>
        </ul>
    );
};

export default PanelMenu;
