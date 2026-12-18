'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import http from '~/services/httpService';
import { CLE_JETON } from '~/zayado/compte';
import { EVENEMENT, INTERVALLE_MS, doitBloquer, lireMaintenance } from '~/zayado/maintenance';

// Une réponse « 503 maintenance » d'un appel quelconque prévient l'écran tout de suite (sans attendre 20 s).
let surveillance = false;
function surveiller() {
    if (surveillance) return;
    surveillance = true;
    http.interceptors.response.use(undefined, (erreur) => {
        const r = erreur?.response;
        if (r?.status === 503 && r?.data?.code === 'maintenance') window.dispatchEvent(new CustomEvent(EVENEMENT));
        return Promise.reject(erreur);
    });
}

function jeton() {
    try {
        return window.localStorage.getItem(CLE_JETON);
    } catch {
        return null;
    }
}

/** Page de maintenance de la Marketplace. La connexion reste ouverte ; le serveur décide ensuite qui passe (« acces »). */
export default function GardeMaintenance({ children }) {
    const chemin = usePathname() || '/';
    const [etat, setEtat] = useState(null);

    const relire = useCallback(() => {
        const j = jeton();
        lireMaintenance(j ? { Authorization: `Bearer ${j}` } : {}).then((e) => {
            if (e) setEtat(e);
        });
    }, []);

    useEffect(() => {
        surveiller();
        relire();
        const id = window.setInterval(() => {
            if (document.visibilityState === 'visible') relire();
        }, INTERVALLE_MS);
        const surRetour = () => {
            if (document.visibilityState === 'visible') relire();
        };
        window.addEventListener(EVENEMENT, relire);
        document.addEventListener('visibilitychange', surRetour);
        return () => {
            window.clearInterval(id);
            window.removeEventListener(EVENEMENT, relire);
            document.removeEventListener('visibilitychange', surRetour);
        };
    }, [relire]);
    // Après une connexion (ou un changement de page), on redemande au serveur : il reconnaît alors le compte.
    useEffect(() => {
        relire();
    }, [chemin, relire]);

    if (doitBloquer(etat, chemin)) {
        return (
            <main data-testid="maintenance-marketplace" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0B1428', color: '#F5F1E8', padding: 24 }}>
                <div style={{ maxWidth: 460, textAlign: 'center' }}>
                    <p style={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#DEC2A3' }}>Zayado Marketplace</p>
                    <h1 style={{ marginTop: 12, fontSize: 26, fontWeight: 700, color: '#F5F1E8' }}>Maintenance en cours</h1>
                    <p data-testid="maintenance-message" style={{ marginTop: 12, fontSize: 15, lineHeight: 1.6, opacity: 0.8 }}>{etat?.message}</p>
                    <p style={{ marginTop: 24, fontSize: 13, opacity: 0.6 }}>Vos commandes et vos données sont en sécurité. Cette page se met à jour toute seule.</p>
                    <a href="/login" style={{ marginTop: 24, display: 'inline-block', fontSize: 13, fontWeight: 600, color: '#DEC2A3', textDecoration: 'underline' }}>Se connecter</a>
                </div>
            </main>
        );
    }
    return (
        <>
            {etat?.active && etat.acces ? (
                <div data-testid="maintenance-bandeau-admin" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999, background: '#FBBF24', color: '#0B1428', fontSize: 12, fontWeight: 600, textAlign: 'center', padding: '4px 12px' }}>
                    Mode maintenance actif sur la Marketplace : les visiteurs voient la page de maintenance. Votre compte garde l&apos;accès (droits vérifiés par le serveur).
                </div>
            ) : null}
            {children}
        </>
    );
}
