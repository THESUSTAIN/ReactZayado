'use client';
import React from 'react';
import { usePathname } from 'next/navigation';
import Providers from '~/redux/provider';
import PageLoader from '~/components/elements/common/PageLoader';
import MobileNavigation from '~/components/shared/navigation/MobileNavigation';
import { FloatButton } from 'antd';

// Espaces pro (vendeur, admin) : menu latéral propre, sans la barre mobile ni le bouton « haut de page » de la vitrine.
const ESPACES_PRO = /^\/espace-(vendeur|admin)(\/|$)/;

export default function Template({ children }) {
    const pro = ESPACES_PRO.test(usePathname() || '');
    return (
        <Providers>
            {children}
            <PageLoader />
            {!pro && <MobileNavigation />}
            {!pro && (
                <FloatButton.BackTop>
                    <button className="ps-btn--backtop">
                        <i className="icon-arrow-up" />
                    </button>
                </FloatButton.BackTop>
            )}
        </Providers>
    );
}
