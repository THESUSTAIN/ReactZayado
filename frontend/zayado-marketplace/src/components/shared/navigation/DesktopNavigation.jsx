import React from 'react';
import Link from 'next/link';
import DefaultMenu from '../../elements/menu/DefaultMenu';
import MenuCategoriesDropdown from '~/components/shared/menus/MenuCategoriesDropdown';
import { MENU_PRINCIPAL } from '~/zayado/navigation';
import { URL_APP } from '~/zayado/config';

export default function DesktopNavigation() {
    return (
        <nav className="navigation" aria-label="Navigation principale">
            <div className="ps-container">
                <div className="navigation__left">
                    <MenuCategoriesDropdown />
                </div>
                <div className="navigation__right">
                    <DefaultMenu source={MENU_PRINCIPAL} className="menu" />
                    <ul className="navigation__extra">
                        <li>
                            <Link href="/vendor/become-a-vendor">Vendre sur Zayado</Link>
                        </li>
                        <li>
                            <a href={URL_APP}>Application Zayado</a>
                        </li>
                    </ul>
                </div>
            </div>
        </nav>
    );
}
