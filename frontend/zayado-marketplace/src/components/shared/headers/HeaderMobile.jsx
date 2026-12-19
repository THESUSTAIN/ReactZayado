'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { estEspaceMarketplace } from '~/zayado/navigation';
import Logo from '~/components/elements/common/Logo';
import MobileHeaderActions from './modules/MobileHeaderActions';

/** En-tête mobile : recherche dans la Marketplace sur ses pages, recherche globale Zayado ailleurs. */
const HeaderMobile = () => {
    const router = useRouter();
    const marketplace = estEspaceMarketplace(usePathname() || '/');
    const [mot, setMot] = useState('');
    function rechercher(e) {
        e.preventDefault();
        const q = mot.trim();
        if (marketplace) {
            if (q) router.push(`/search?keyword=${encodeURIComponent(q)}`);
        } else router.push(q ? `/recherche?q=${encodeURIComponent(q)}` : '/recherche');
    }
    return (
        <header className="header header--mobile">
            <div className="header__top">
                <div className="header__left">
                    <p>{marketplace ? 'Zayado Marketplace : des offres choisies pour les entrepreneurs' : 'La maison des entrepreneurs qui avancent en équilibre'}</p>
                </div>
                <div className="header__right">
                    <ul className="navigation__extra">
                        <li>
                            {marketplace ? <Link href="/recherche">Tout Zayado</Link> : <Link href="/marketplace">Marketplace</Link>}
                        </li>
                    </ul>
                </div>
            </div>
            <div className="navigation--mobile">
                <div className="navigation__left">
                    <Logo />
                </div>
                <MobileHeaderActions />
            </div>
            <div className="ps-search--mobile">
                <form className="ps-form--search-mobile" onSubmit={rechercher} role="search">
                    <div className="form-group--nest">
                        <input
                            className="form-control"
                            type="search"
                            value={mot}
                            onChange={(e) => setMot(e.target.value)}
                            placeholder={marketplace ? 'Rechercher dans la Marketplace' : 'Rechercher sur Zayado'}
                            aria-label={marketplace ? 'Rechercher un produit dans la Marketplace' : 'Rechercher sur Zayado'}
                        />
                        <button type="submit" aria-label="Rechercher">
                            <i className="icon-magnifier" />
                        </button>
                    </div>
                </form>
            </div>
        </header>
    );
};

export default HeaderMobile;
