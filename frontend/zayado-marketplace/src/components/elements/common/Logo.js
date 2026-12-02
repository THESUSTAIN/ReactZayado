import React from 'react';
import Link from 'next/link';

const Logo = () => (
    <Link href="/" className="ps-logo zy-logo" aria-label="Zayado Marketplace — accueil">
        <img src="/static/img/zayado-logo.png" alt="" width="40" height="40" />
        <span>
            Zayado <small>Marketplace</small>
        </span>
    </Link>
);

export default Logo;
