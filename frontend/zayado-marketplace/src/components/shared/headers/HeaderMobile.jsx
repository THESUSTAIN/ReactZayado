'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Logo from '~/components/elements/common/Logo';
import MobileHeaderActions from './modules/MobileHeaderActions';

const HeaderMobile = () => {
    const router = useRouter();
    const [mot, setMot] = useState('');
    function rechercher(e) {
        e.preventDefault();
        if (mot.trim()) router.push(`/search?keyword=${encodeURIComponent(mot.trim())}`);
    }
    return (
        <header className="header header--mobile">
            <div className="header__top">
                <div className="header__left">
                    <p>Des produits choisis auprès de vendeurs indépendants</p>
                </div>
                <div className="header__right">
                    <ul className="navigation__extra">
                        <li>
                            <Link href="/vendor/become-a-vendor">Vendre sur Zayado</Link>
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
                            placeholder="Rechercher un produit…"
                            aria-label="Rechercher un produit"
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
