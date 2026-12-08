'use client';
import React from 'react';
import Link from 'next/link';
import { useLogo } from '~/page-builder/rendu/Site';

/** Logo de la vitrine : celui des Paramètres du site du Page Builder s'il est publié, sinon le logo Zayado. */
const Logo = () => {
    const logo = useLogo();
    return (
        <Link href="/" className="ps-logo zy-logo" aria-label="Zayado Marketplace — accueil">
            <img src={logo} alt="" width="40" height="40" />
            <span>
                Zayado <small>Marketplace</small>
            </span>
        </Link>
    );
};

export default Logo;
