'use client';
import React, { useState } from 'react';
import http from '~/services/httpService';
import { LIENS_APP } from '~/zayado/config';

/** Inscription aux nouveautés : enregistrée dans les contacts Zayado (POST /api/leads). */
const Newsletters = ({ layout }) => {
    const [email, setEmail] = useState('');
    const [etat, setEtat] = useState({ statut: 'repos', texte: '' });

    async function envoyer(e) {
        e.preventDefault();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
            setEtat({ statut: 'erreur', texte: 'Adresse e-mail invalide.' });
            return;
        }
        setEtat({ statut: 'envoi', texte: '' });
        try {
            await http.post('/leads', { email: email.trim(), source: 'marketplace-newsletter' });
            setEtat({ statut: 'ok', texte: 'Merci ! Vous recevrez nos nouveautés.' });
            setEmail('');
        } catch {
            setEtat({ statut: 'erreur', texte: "L'inscription n'a pas abouti. Réessayez dans un instant." });
        }
    }

    return (
        <section className="ps-newsletter">
            <div className={layout === 'container' ? ' container' : 'ps-container'}>
                <form className="ps-form--newsletter" onSubmit={envoyer} noValidate>
                    <div className="row">
                        <div className="col-xl-5 col-lg-12 col-md-12 col-sm-12 col-12">
                            <div className="ps-form__left">
                                <h3>Nouveautés</h3>
                                <p>Recevez par e-mail les nouveaux produits et les nouvelles boutiques.</p>
                            </div>
                        </div>
                        <div className="col-xl-7 col-lg-12 col-md-12 col-sm-12 col-12">
                            <div className="ps-form__right">
                                <div className="form-group--nest">
                                    <input
                                        className="form-control"
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="Adresse e-mail"
                                        aria-label="Adresse e-mail"
                                        autoComplete="email"
                                    />
                                    <button className="ps-btn" type="submit" disabled={etat.statut === 'envoi'}>
                                        {etat.statut === 'envoi' ? 'Envoi…' : "S'inscrire"}
                                    </button>
                                </div>
                                {etat.texte && (
                                    <p className={`zy-message zy-message--${etat.statut}`} role="status">
                                        {etat.texte}
                                    </p>
                                )}
                                <p className="zy-note">
                                    Désinscription en un clic dans chaque e-mail.{' '}
                                    <a href={LIENS_APP.confidentialite}>Politique de confidentialité</a>
                                </p>
                            </div>
                        </div>
                    </div>
                </form>
            </div>
        </section>
    );
};

export default Newsletters;
