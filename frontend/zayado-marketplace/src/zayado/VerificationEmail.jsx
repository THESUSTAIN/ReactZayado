'use client';
/**
 * Bandeau « Confirmez votre adresse e-mail » : affiché tant que l'adresse d'une inscription par mot de passe
 * n'est pas confirmée. L'achat et la demande VENDEUR restent refusés par l'API jusque-là.
 */
import React, { useEffect, useState } from 'react';
import { Alert } from 'antd';
import { lienLocal, messageErreur, renvoyerVerification } from '~/zayado/compte';
import { useProfils } from '~/zayado/acces';

export default function BandeauVerification({ action = 'acheter et vendre sur la Marketplace' }) {
    const { isLoggedIn, emailVerifie, email } = useProfils();
    const [etat, setEtat] = useState({ envoi: false, message: '', erreur: '' });
    const [local, setLocal] = useState('');
    useEffect(() => setLocal(lienLocal()), []);
    if (!isLoggedIn || emailVerifie) return null;

    async function renvoyer() {
        setEtat({ envoi: true, message: '', erreur: '' });
        try {
            const r = await renvoyerVerification();
            setLocal(r.lien_direct || '');
            setEtat({ envoi: false, message: r.envoye ? `Un nouvel e-mail a été envoyé à ${email}.` : '', erreur: '' });
        } catch (e) {
            setEtat({ envoi: false, message: '', erreur: messageErreur(e, "L'e-mail n'a pas pu être envoyé. Réessayez.") });
        }
    }

    return (
        <Alert
            className="zy-verification-email"
            type="warning"
            showIcon
            data-testid="mp-verification-email"
            message="Confirmez votre adresse e-mail"
            description={
                <>
                    <p>
                        Nous avons envoyé un lien de confirmation à <strong>{email}</strong>. Ouvrez-le pour {action}.
                    </p>
                    {etat.message && <p role="status">{etat.message}</p>}
                    {etat.erreur && <p role="alert">{etat.erreur}</p>}
                    {local && (
                        <p>
                            Développement local (pas d'e-mail) : <a href={local}>ouvrir le lien de confirmation</a>
                        </p>
                    )}
                    <button type="button" className="ps-btn ps-btn--outline" onClick={renvoyer} disabled={etat.envoi}>
                        {etat.envoi ? 'Envoi…' : "Renvoyer l'e-mail"}
                    </button>
                </>
            }
        />
    );
}
