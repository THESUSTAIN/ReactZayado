'use client';
import React from 'react';
import { useSite } from '~/page-builder/rendu/Site';

const FooterCopyright = () => {
    const texte = useSite().pied?.copyright;
    return (
        <div className="ps-footer__copyright">
            <p>{texte || <>&copy; {new Date().getFullYear()} Zayado. Tous droits réservés.</>}</p>
        </div>
    );
};

export default FooterCopyright;
