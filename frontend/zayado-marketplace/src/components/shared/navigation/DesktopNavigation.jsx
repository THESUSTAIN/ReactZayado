'use client';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import DefaultMenu from '../../elements/menu/DefaultMenu';
import MenuCategoriesDropdown from '~/components/shared/menus/MenuCategoriesDropdown';
import { estEspaceMarketplace } from '~/zayado/navigation';
import useMenu from '~/zayado/useMenu';
import { URL_APP } from '~/zayado/config';

/** Navigation principale : l'écosystème Zayado. Les rayons de produits ne s'affichent que dans l'espace Marketplace. */
export default function DesktopNavigation() {
    const marketplace = estEspaceMarketplace(usePathname() || '/');
    // Sous-menus : liste déroulante au survol (classe « sub-menu » du thème).
    const menu = useMenu().map((m) => (m.subMenu?.length ? { ...m, subClass: 'sub-menu' } : m));
    return (
        <nav className="navigation" aria-label="Navigation principale">
            <div className="ps-container">
                {marketplace ? (
                    <div className="navigation__left">
                        <MenuCategoriesDropdown />
                    </div>
                ) : null}
                <div className="navigation__right">
                    <DefaultMenu source={menu} className="menu" />
                    <ul className="navigation__extra">
                        {marketplace ? (
                            <li>
                                <Link href="/recherche" data-testid="lien-recherche-globale">
                                    <i className="icon-magnifier" /> Tout Zayado
                                </Link>
                            </li>
                        ) : null}
                        <li>
                            <a href={URL_APP}>Application VisionAct</a>
                        </li>
                    </ul>
                </div>
            </div>
        </nav>
    );
}
