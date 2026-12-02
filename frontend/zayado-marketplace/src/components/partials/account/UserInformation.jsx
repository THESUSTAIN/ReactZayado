'use client';
import React from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import EspaceCompte from '~/zayado/EspaceCompte';
import { LIENS_APP, URL_APP } from '~/zayado/config';

const ROLES = { client: 'Client', vendeur: 'Vendeur', admin: 'Administrateur' };

export default function UserInformation() {
    const { email, role } = useSelector(({ user }) => user);
    return (
        <EspaceCompte>
            <div className="ps-section--account-setting">
                <div className="ps-section__header">
                    <h3>Mon compte</h3>
                </div>
                <div className="ps-section__content">
                    <table className="table ps-table--zy">
                        <tbody>
                            <tr>
                                <th scope="row">Adresse e-mail</th>
                                <td>{email}</td>
                            </tr>
                            <tr>
                                <th scope="row">Type de compte</th>
                                <td>{ROLES[role] || role}</td>
                            </tr>
                        </tbody>
                    </table>
                    <p>
                        Votre compte est commun à la marketplace et à l'application Zayado. Pour modifier votre profil
                        ou votre mot de passe, rendez-vous dans{' '}
                        <a href={URL_APP}>l'application Zayado</a>.
                    </p>
                    {role === 'vendeur' || role === 'admin' ? (
                        <a className="ps-btn" href={LIENS_APP.espaceVendeur}>
                            Gérer ma boutique
                        </a>
                    ) : (
                        <Link className="ps-btn ps-btn--outline" href="/vendor/become-a-vendor">
                            Vendre sur Zayado
                        </Link>
                    )}
                </div>
            </div>
        </EspaceCompte>
    );
}
