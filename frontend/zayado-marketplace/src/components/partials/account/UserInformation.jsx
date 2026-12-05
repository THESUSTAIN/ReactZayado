'use client';
import React from 'react';
import Link from 'next/link';
import EspaceCompte from '~/zayado/EspaceCompte';
import { BoutonEspace, STATUTS_VENDEUR, useProfils } from '~/zayado/acces';
import BandeauVerification from '~/zayado/VerificationEmail';

export default function UserInformation() {
    const { email, emailVerifie, profils, vendeurStatut, adminMarketplace } = useProfils();
    return (
        <EspaceCompte>
            <div className="ps-section--account-setting">
                <div className="ps-section__header">
                    <h3>Mon compte</h3>
                </div>
                <div className="ps-section__content">
                    <BandeauVerification />
                    <table className="table ps-table--zy">
                        <tbody>
                            <tr>
                                <th scope="row">Adresse e-mail</th>
                                <td>
                                    {email}
                                    {emailVerifie ? ' · confirmée' : ' · à confirmer'}
                                </td>
                            </tr>
                            <tr>
                                <th scope="row">Profils Marketplace</th>
                                <td data-testid="mp-profils">
                                    {[profils.client && 'Client', vendeurStatut !== 'aucun' && `Vendeur (${STATUTS_VENDEUR[vendeurStatut].toLowerCase()})`,
                                        adminMarketplace && 'Administrateur Marketplace']
                                        .filter(Boolean)
                                        .join(' · ')}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <p>
                        Votre identité Zayado est commune à la Marketplace, à l'application, à l'espace Entreprise et à
                        l'administration. Vos profils et vos droits restent propres à chaque application. Pour modifier
                        votre profil, votre mot de passe ou vos connexions Google / Facebook, ouvrez l'application Zayado.
                    </p>
                    <div className="zy-onboarding__actions">
                        <BoutonEspace espace="app" chemin="/compte" className="ps-btn" testid="mp-compte-vers-app">
                            Accéder à Zayado App
                        </BoutonEspace>
                        {vendeurStatut === 'actif' ? (
                            <BoutonEspace espace="app" chemin="/espace-vendeur" className="ps-btn ps-btn--outline">
                                Gérer ma boutique
                            </BoutonEspace>
                        ) : (
                            <Link className="ps-btn ps-btn--outline" href="/vendor/onboarding">
                                {vendeurStatut === 'aucun' ? 'Devenir vendeur' : 'Ma demande vendeur'}
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        </EspaceCompte>
    );
}
