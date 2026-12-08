'use client';
/**
 * Raccord entre une page de la vitrine et sa mise en page du Page Builder.
 *
 *   <FournisseurMiseEnPage cle="vitrine:boutique" doc={publiée ou null} page={données de Pages}>
 *       <PageContainer> … <ZoneBuilder module={(reglages) => <ContenuMetier …/>} /> … </PageContainer>
 *   </FournisseurMiseEnPage>
 *
 * Sans mise en page publiée, ZoneBuilder affiche le module tel qu'avant (aucune régression). Avec, il affiche les
 * sections du Builder et place le module métier à l'endroit du widget système « Module métier ».
 * Aperçu sur la vraie vitrine : « ?apercu-builder=1 » charge le BROUILLON par l'API d'administration (jeton
 * administrateur exigé par le serveur) — un brouillon n'est jamais servi aux visiteurs.
 */
import React, { createContext, useContext, useEffect, useState } from 'react';
import RenduPage from './Rendu';
import { estApercu } from './Site';

const ContexteMiseEnPage = createContext(null);
export const useMiseEnPage = () => useContext(ContexteMiseEnPage);

export function FournisseurMiseEnPage({ cle, doc = null, page = null, nomPage = '', children }) {
    const [etat, setEtat] = useState({ doc, apercu: false });
    useEffect(() => {
        setEtat({ doc, apercu: false });
        if (!cle || !estApercu()) return;
        import('~/espace-pro/lib/api').then(({ call }) =>
            call(`/admin/marketplace/builder/documents/${encodeURIComponent(cle)}`)
                .then((d) => setEtat({ doc: d.contenu, apercu: true }))
                .catch(() => null),
        );
    }, [cle, doc]);
    return (
        <ContexteMiseEnPage.Provider value={{ cle, doc: etat.doc, apercu: etat.apercu, page, nomPage }}>
            {etat.apercu ? (
                <div className="zb-bandeau-apercu" role="status" data-testid="zb-bandeau-apercu">
                    Aperçu du brouillon du Page Builder — non visible des visiteurs.
                </div>
            ) : null}
            {children}
        </ContexteMiseEnPage.Provider>
    );
}

/**
 * module : élément React, ou fonction (réglages du module) → élément. children : équivalent à un module fixe.
 * page   : données de la rubrique Pages (titre, contenu, FAQ) pour le widget « Contenu de la page ».
 */
export default function ZoneBuilder({ module, children, page, nomModule }) {
    const ctx = useMiseEnPage();
    const rendreModule = (reglages) => (typeof module === 'function' ? module(reglages || {}) : module ?? children ?? null);
    const doc = ctx?.doc;
    if (!doc?.sections?.length) return <>{rendreModule({})}</>;
    return (
        <RenduPage
            doc={doc}
            contexte={{ edition: false, appareil: 'd', cle: ctx.cle, page: page ?? ctx.page, nomPage: ctx.nomPage, module: rendreModule, nomModule }}
        />
    );
}

/** Réglages de page (Paramètres de page) : en-tête / pied masqués. */
export function useReglagesPage() {
    return useMiseEnPage()?.doc?.settings || {};
}
