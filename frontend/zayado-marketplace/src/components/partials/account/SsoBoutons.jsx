'use client';
import React, { useEffect, useState } from 'react';
import { Alert } from 'antd';
import { demarrerSso, fournisseursSso, messageErreur } from '~/zayado/compte';
import { urlConnexionZayado } from '~/zayado/acces';

/**
 * Connexion par l'identité Zayado (session de l'App), Google, Microsoft, Facebook ou TheSustain.
 * Chaque bouton n'apparaît que si la méthode est configurée ET activée pour la Marketplace
 * (Zayado Admin › Paramètres › Configuration des SSO) ; le serveur refuse de toute façon les autres.
 * `consentement` : l'utilisateur a coché les conditions (inscription) ; sinon le serveur le demandera
 * avant toute création de compte.
 */
export default function SsoBoutons({ suite = '/', profil = 'client', consentement = false, verifierAvant, dispo: dispoParent }) {
    const [dispoLocal, setDispo] = useState({});
    const dispo = dispoParent || dispoLocal;
    const [envoi, setEnvoi] = useState('');
    const [erreur, setErreur] = useState('');

    useEffect(() => {
        if (dispoParent) return undefined;
        let actif = true;
        fournisseursSso().then((d) => actif && setDispo(d));
        return () => {
            actif = false;
        };
    }, [dispoParent]);

    async function lancer(fournisseur) {
        if (verifierAvant && !(await verifierAvant())) return;
        setErreur('');
        setEnvoi(fournisseur);
        try {
            await demarrerSso(fournisseur, { suite, profil, consentement });
        } catch (e) {
            setEnvoi('');
            setErreur(messageErreur(e, 'Connexion impossible pour le moment. Réessayez dans un instant.'));
        }
    }

    return (
        <div className="zy-sso" data-testid="mp-sso">
            <p className="zy-sso__separateur">
                <span>ou</span>
            </p>
            {erreur && <Alert type="error" showIcon message={erreur} className="mb-3" role="alert" />}
            <a className="zy-sso__bouton zy-sso__bouton--zayado" href={urlConnexionZayado(suite)} data-testid="mp-sso-zayado">
                <img src="/static/img/zayado-logo.png" alt="" width="20" height="20" />
                Continuer avec mon compte Zayado
            </a>
            {dispo.google && (
                <button type="button" className="zy-sso__bouton" onClick={() => lancer('google')} disabled={!!envoi} data-testid="mp-sso-google">
                    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
                        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                    </svg>
                    {envoi === 'google' ? 'Redirection vers Google…' : 'Continuer avec Google'}
                </button>
            )}
            {dispo.microsoft && (
                <button type="button" className="zy-sso__bouton" onClick={() => lancer('microsoft')} disabled={!!envoi} data-testid="mp-sso-microsoft">
                    <svg viewBox="0 0 23 23" width="20" height="20" aria-hidden="true">
                        <path fill="#F25022" d="M1 1h10v10H1z" />
                        <path fill="#7FBA00" d="M12 1h10v10H12z" />
                        <path fill="#00A4EF" d="M1 12h10v10H1z" />
                        <path fill="#FFB900" d="M12 12h10v10H12z" />
                    </svg>
                    {envoi === 'microsoft' ? 'Redirection vers Microsoft…' : 'Continuer avec Microsoft'}
                </button>
            )}
            {dispo.thesustain && (
                <button type="button" className="zy-sso__bouton" onClick={() => lancer('thesustain')} disabled={!!envoi} data-testid="mp-sso-thesustain">
                    <span aria-hidden="true" className="zy-sso__initiale">TS</span>
                    {envoi === 'thesustain' ? 'Redirection vers TheSustain…' : 'Continuer avec TheSustain'}
                </button>
            )}
            {dispo.facebook && (
                <button type="button" className="zy-sso__bouton" onClick={() => lancer('facebook')} disabled={!!envoi} data-testid="mp-sso-facebook">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                        <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v2.9h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z" />
                    </svg>
                    {envoi === 'facebook' ? 'Redirection vers Facebook…' : 'Continuer avec Facebook'}
                </button>
            )}
        </div>
    );
}
