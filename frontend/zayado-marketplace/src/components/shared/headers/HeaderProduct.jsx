import React, { useEffect } from 'react';
import MenuCategoriesDropdown from '~/components/shared/menus/MenuCategoriesDropdown';
import SearchHeader from '~/components/shared/headers/modules/SearchHeader';
import HeaderActions from '~/components/shared/headers/modules/HeaderActions';
import DesktopNavigation from '~/components/shared/navigation/DesktopNavigation';
import OnHeaderProduct from '~/components/elements/products/OnHeaderProduct';
import { stickyHeader } from '~/utilities/common-helpers';
import Logo from '~/components/elements/common/Logo';

const HeaderProduct = ({ product }) => {
    useEffect(() => {
        if (process.browser) {
            window.addEventListener('scroll', stickyHeader);
        }
    }, []);

    return (
        <header
            className="header header--1 header--product"
            data-sticky="true"
            id="headerSticky">
            <div className="header__top">
                <div className="ps-container">
                    <div className="header__left">
                        <Logo />
                        <MenuCategoriesDropdown />
                    </div>
                    <div className="header__center">
                        <SearchHeader />
                    </div>
                    <div className="header__right">
                        <HeaderActions />
                    </div>
                </div>
            </div>
            <DesktopNavigation />
            <nav className="navigation navigation--product">
                <div className="container">
                    <OnHeaderProduct product={product} />
                </div>
            </nav>
        </header>
    );
};
export default HeaderProduct;
