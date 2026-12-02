import React from 'react';
import Link from 'next/link';
import { MENU_PRINCIPAL } from '~/zayado/navigation';
import { URL_APP } from '~/zayado/config';

const PanelMenu = () => (
    <ul className="menu--mobile-2 zy-menu-mobile">
        {MENU_PRINCIPAL.map((l) => (
            <li key={l.url}>
                <Link href={l.url}>{l.text}</Link>
            </li>
        ))}
        <li>
            <Link href="/vendor/become-a-vendor">Vendre sur Zayado</Link>
        </li>
        <li>
            <Link href="/account/user-information">Mon compte</Link>
        </li>
        <li>
            <a href={URL_APP}>Application Zayado</a>
        </li>
    </ul>
);

export default PanelMenu;
