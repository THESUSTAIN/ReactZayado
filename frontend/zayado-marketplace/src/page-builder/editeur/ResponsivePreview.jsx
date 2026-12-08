'use client';
/**
 * Appareil affiché (Ordinateur, Tablette, Mobile), aperçu instantané sans outils d'édition, plein écran, et aperçu
 * sur la vraie vitrine (brouillon, « ?apercu-builder=1 », réservé aux administrateurs).
 */
import React from 'react';
import { Segmented, Tooltip, message } from 'antd';
import http from '~/services/httpService';

export const APPAREILS_UI = [
    { value: 'd', label: <i className="icon-laptop" />, titre: 'Ordinateur' },
    { value: 't', label: <i className="icon-tablet" />, titre: 'Tablette (820 px)' },
    { value: 'm', label: <i className="icon-smartphone" />, titre: 'Mobile (390 px)' },
];

/** Adresse réelle de la page pour l'aperçu sur la vitrine. */
export async function adresseApercu(info) {
    if (info.cle === 'vitrine:produit') {
        const { data } = await http.get('/catalogue/produits', { params: { taille: 1 } });
        if (!data.items?.[0]) throw new Error('Aucune fiche en ligne pour l’aperçu.');
        return `/product/${data.items[0].id}`;
    }
    if (info.cle === 'vitrine:article') {
        const { data } = await http.get('/cms/articles');
        if (!data.items?.[0]) throw new Error('Aucun article publié pour l’aperçu.');
        return `/${data.items[0].slug}`;
    }
    if (info.page?.slug === 'boutique-vendeur') {
        const { data } = await http.get('/catalogue/boutiques');
        if (!data.items?.[0]) throw new Error('Aucune boutique pour l’aperçu.');
        return `/store/${data.items[0].slug}`;
    }
    const systeme = { panier: '/account/shopping-cart', commande: '/account/checkout', favoris: '/account/wishlist', comparateur: '/account/compare', 'suivi-commande': '/account/orders', 404: '/zz-page-introuvable' };
    if (info.page?.systeme && systeme[info.page.slug]) return systeme[info.page.slug];
    return info.adresse || '/';
}

export default function ResponsivePreview({ appareil, setAppareil, apercu, setApercu, pleinEcran, setPleinEcran, info, avantApercu }) {
    const vitrine = async () => {
        const fenetre = window.open('about:blank', '_blank');
        try {
            await avantApercu?.();
            const adresse = await adresseApercu(info);
            const url = `${adresse}${adresse.includes('?') ? '&' : '?'}apercu-builder=1`;
            if (fenetre) fenetre.location.href = url;
            else window.open(url, '_blank');
        } catch (e) {
            fenetre?.close();
            message.error(e.message);
        }
    };
    return (
        <div className="zbe-responsive" data-testid="zbe-responsive">
            <Segmented size="small" value={appareil} onChange={setAppareil}
                options={APPAREILS_UI.map((a) => ({ value: a.value, label: <Tooltip title={a.titre}><span data-testid={`zbe-appareil-${a.value}`}>{a.label}</span></Tooltip> }))} />
            <Tooltip title={apercu ? 'Revenir à l’édition' : 'Aperçu instantané (sans outils d’édition)'}>
                <button type="button" className={`zbe-bouton-icone${apercu ? ' actif' : ''}`} onClick={() => setApercu(!apercu)} data-testid="zbe-apercu"><i className="icon-eye" /></button>
            </Tooltip>
            <Tooltip title={pleinEcran ? 'Quitter le plein écran' : 'Plein écran'}>
                <button type="button" className={`zbe-bouton-icone${pleinEcran ? ' actif' : ''}`} onClick={() => setPleinEcran(!pleinEcran)} data-testid="zbe-plein-ecran"><i className={pleinEcran ? 'icon-frame-contract' : 'icon-frame-expand'} /></button>
            </Tooltip>
            {info.type !== 'template' ? (
                <Tooltip title="Aperçu du brouillon sur la vraie vitrine (nouvel onglet)">
                    <button type="button" className="zbe-bouton-icone" onClick={vitrine} data-testid="zbe-apercu-vitrine"><i className="icon-launch" /></button>
                </Tooltip>
            ) : null}
        </div>
    );
}
