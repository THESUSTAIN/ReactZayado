'use client';
import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Logo from '~/components/elements/common/Logo';
import SearchHeader from '~/components/shared/headers/modules/SearchHeader';
import RechercheGlobale from '~/components/shared/headers/modules/RechercheGlobale';
import DesktopNavigation from '~/components/shared/navigation/DesktopNavigation';
import HeaderActions from '~/components/shared/headers/modules/HeaderActions';
import { stickyHeader } from '~/utilities/common-helpers';
import MenuCategoriesDropdown from '~/components/shared/menus/MenuCategoriesDropdown';
import { estEspaceMarketplace } from '~/zayado/navigation';

/** En-tête : recherche dans la Marketplace sur ses pages, recherche globale Zayado partout ailleurs. */
const HeaderDefault = () => {
    const marketplace = estEspaceMarketplace(usePathname() || '/');
    useEffect(() => {
        if (process.browser) {
            window.addEventListener('scroll', stickyHeader);
        }
    }, []);

    return (
        <header
            className="header header--1"
            data-sticky="true"
            id="headerSticky">
            <div className="header__top">
                <div className="ps-container">
                    <div className="header__left">
                        <Logo />
                        {marketplace ? <MenuCategoriesDropdown /> : null}
                    </div>
                    <div className="header__center">
                        {marketplace ? <SearchHeader /> : <RechercheGlobale />}
                    </div>
                    <div className="header__right">
                        <HeaderActions />
                    </div>
                </div>
            </div>
            <DesktopNavigation />
        </header>
    );
};

export default HeaderDefault;
