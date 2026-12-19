'use client';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLogo } from '~/page-builder/rendu/Site';
import { estEspaceMarketplace } from '~/zayado/navigation';

/**
 * Logo de la vitrine : celui des Paramètres du site du Page Builder s'il est publié, sinon le logo Zayado.
 * Vitrine Zayado (2026-12-19) : la mention « Marketplace » ne s'affiche que dans l'espace Marketplace,
 * qui garde son propre accueil (/marketplace) ; ailleurs, le logo mène à l'accueil de l'écosystème.
 */
const Logo = () => {
    const logo = useLogo();
    const marketplace = estEspaceMarketplace(usePathname() || '/');
    return (
        <Link href={marketplace ? '/marketplace' : '/'} className="ps-logo zy-logo"
            aria-label={marketplace ? 'Zayado Marketplace — accueil de la Marketplace' : 'Zayado — accueil'}>
            <img src={logo} alt="" width="40" height="40" />
            <span>
                Zayado {marketplace ? <small>Marketplace</small> : null}
            </span>
        </Link>
    );
};

export default Logo;
