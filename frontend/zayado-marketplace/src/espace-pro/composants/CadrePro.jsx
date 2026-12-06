'use client';
/**
 * Cadre commun des espaces pro de la Marketplace (vendeur, admin) : racine .zy-pro (styles confinés),
 * thème clair/sombre, menu latéral, en-tête et zone de contenu.
 */
import React from 'react';
import Link from 'next/link';
import { useThemePro } from '~/espace-pro/lib/themePro';

export function CadrePro({ titre, icone, menu, children, testid, largeur = 'max-w-4xl', actions }) {
    const [theme] = useThemePro();
    return (
        <div className="zy-pro">
            <div className={`min-h-screen text-offwhite ${theme === 'clair' ? 'pro-clair pro-cours' : 'pro-sombre'}`} data-testid={testid}>
                {menu}
                <div className="lg:pl-[288px]">
                    <header
                        className="entete-navy sticky top-0 z-20 hidden items-center gap-3 border-b border-white/5 px-4 py-3 backdrop-blur-xl sm:px-6 lg:flex"
                        style={{ background: 'rgba(11,26,61,0.6)' }}>
                        {icone}
                        <h1 className="m-0 font-display text-lg font-bold text-offwhite sm:text-xl">{titre}</h1>
                        <div className="esp-clair ml-auto flex items-center gap-2">
                            {actions}
                            <Link
                                href="/"
                                className="rounded-full bg-[#294174] px-4 py-1.5 text-xs font-semibold text-white hover:text-white"
                                data-testid="pro-acces-marketplace">
                                Accéder à la Marketplace
                            </Link>
                        </div>
                    </header>
                    <main className={`mx-auto ${largeur} space-y-4 px-4 pb-24 pt-5 sm:px-6`}>{children}</main>
                </div>
            </div>
        </div>
    );
}
