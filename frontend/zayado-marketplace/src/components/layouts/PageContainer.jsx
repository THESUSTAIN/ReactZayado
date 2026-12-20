'use client';
import React from 'react';
import HeaderDefault from '~/components/shared/headers/HeaderDefault';
import FooterFullwidth from '~/components/shared/footers/FooterFullwidth';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import HeaderMobile from '~/components/shared/headers/HeaderMobile';
import { BarreAnnonce, PiedMinimal, useSite } from '~/page-builder/rendu/Site';
import { useReglagesPage } from '~/page-builder/rendu/ZoneBuilder';
import { PiedDuSite } from '~/components/shared/footers/PiedConfigurable';

const initHeaders = (
    <>
        <HeaderDefault />
        <HeaderMobile />
    </>
);
const initFooters = <FooterFullwidth />;

// Modèles de pied de page des Paramètres du site (Page Builder). Sans réglage publié : pied de page d'origine.
const PIEDS = { complet: FooterFullwidth, simple: FooterDefault, minimal: PiedMinimal };

const PageContainer = ({
    header = initHeaders,
    footer = initFooters,
    children,
}) => {
    const site = useSite();
    const page = useReglagesPage();
    // Paramètres du site › Pied de page (2026-12-20) : affichage, modèle, couleurs, logo, menus, newsletter.
    const pied = <PiedDuSite parDefaut={footer} modelesOrigine={PIEDS} />;
    void site;
    return (
        <>
            {page.masquer_entete ? null : (
                <>
                    <BarreAnnonce />
                    {header}
                </>
            )}
            {children}
            {page.masquer_pied ? null : pied}
        </>
    );
};

export default PageContainer;
