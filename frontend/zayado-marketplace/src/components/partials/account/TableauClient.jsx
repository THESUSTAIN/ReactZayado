'use client';
/**
 * Tableau de bord de l'espace client (/espace-client) : vue d'ensemble des fonctions déjà présentes dans
 * « Mon compte » (commandes, rendez-vous, messages, panier, favoris), avec les données réelles de l'API.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { Spin } from 'antd';
import EspaceCompte from '~/zayado/EspaceCompte';
import BandeauVerification from '~/zayado/VerificationEmail';
import { mesCommandes } from '~/zayado/commandes';
import { prix } from '~/zayado/format';
import http from '~/services/httpService';

const RDV = { en_attente: 'En attente de paiement', confirme: 'Confirmé', realise: 'Réalisé', annule: 'Annulé' };

function Carte({ titre, valeur, lien, texteLien, icone, testid }) {
    return (
        <div className="col-sm-6 col-lg-4 mb-4">
            <div className="zy-carte-client" data-testid={testid}>
                <i className={icone} aria-hidden="true" />
                <p className="zy-carte-client__titre">{titre}</p>
                <p className="zy-carte-client__valeur">{valeur ?? <Spin size="small" />}</p>
                <Link href={lien}>{texteLien}</Link>
            </div>
        </div>
    );
}

export default function TableauClient() {
    const { email } = useSelector(({ user }) => user);
    const { cartItems = [], wishlistItems = [] } = useSelector(({ ecomerce }) => ecomerce);
    const [commandes, setCommandes] = useState(null);
    const [rdv, setRdv] = useState(null);
    const [nonLus, setNonLus] = useState(null);

    useEffect(() => {
        mesCommandes().then(setCommandes).catch(() => setCommandes([]));
        http.get('/marketplace/rendez-vous').then(({ data }) => setRdv(data.items || [])).catch(() => setRdv([]));
        http.get('/marketplace/conversations').then(({ data }) => setNonLus(data.non_lus || 0)).catch(() => setNonLus(0));
    }, []);

    const maintenant = Date.now();
    const aVenir = (rdv || []).filter((r) => r.statut === 'confirme' && new Date(r.debut).getTime() >= maintenant);

    return (
        <EspaceCompte>
            <div className="ps-section--account-setting" data-testid="espace-client">
                <div className="ps-section__header">
                    <h3>Mon espace client</h3>
                    <p>Bonjour {email}, voici l'essentiel de votre compte.</p>
                </div>
                <BandeauVerification />
                <div className="row mt-4">
                    <Carte testid="client-carte-commandes" icone="icon-papers" titre="Commandes passées"
                        valeur={commandes ? commandes.length : null} lien="/account/orders" texteLien="Mes commandes" />
                    <Carte testid="client-carte-rdv" icone="icon-calendar-full" titre="Rendez-vous à venir"
                        valeur={rdv ? aVenir.length : null} lien="/account/appointments" texteLien="Mes rendez-vous" />
                    <Carte testid="client-carte-messages" icone="icon-bubble" titre="Messages non lus"
                        valeur={nonLus} lien="/account/messages" texteLien="Mes messages" />
                    <Carte testid="client-carte-panier" icone="icon-bag2" titre="Articles dans le panier"
                        valeur={cartItems.reduce((s, i) => s + (i.quantity || 1), 0)} lien="/account/shopping-cart" texteLien="Mon panier" />
                    <Carte testid="client-carte-favoris" icone="icon-heart" titre="Favoris"
                        valeur={wishlistItems.length} lien="/account/wishlist" texteLien="Mes favoris" />
                    <Carte testid="client-carte-profil" icone="icon-user" titre="Mon profil"
                        valeur="" lien="/account/user-information" texteLien="Gérer mes informations" />
                </div>

                <h4 className="mt-2">Dernières commandes</h4>
                {!commandes ? (
                    <Spin />
                ) : commandes.length === 0 ? (
                    <p>
                        Aucune commande pour le moment. <Link href="/shop">Découvrir les produits</Link>
                    </p>
                ) : (
                    <div className="table-responsive">
                        <table className="table ps-table--zy-commandes" data-testid="client-dernieres-commandes">
                            <thead>
                                <tr>
                                    <th>Commande</th>
                                    <th>Date</th>
                                    <th>Total</th>
                                    <th>État</th>
                                </tr>
                            </thead>
                            <tbody>
                                {commandes.slice(0, 5).map((c) => (
                                    <tr key={c.id}>
                                        <td>
                                            <Link href={`/account/orders/${c.id}`}>{c.numero}</Link>
                                        </td>
                                        <td>{new Date(c.creee_le).toLocaleDateString('fr-FR')}</td>
                                        <td>{prix(c.montant)}</td>
                                        <td>{c.statut_libelle || c.statut}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {aVenir.length > 0 && (
                    <>
                        <h4 className="mt-4">Prochains rendez-vous</h4>
                        <ul className="zy-liste-rdv" data-testid="client-prochains-rdv">
                            {aVenir.slice(0, 3).map((r) => (
                                <li key={r.id}>
                                    <strong>{r.debut_local}</strong> · {r.titre} ({r.boutique}) — {RDV[r.statut] || r.statut}
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </EspaceCompte>
    );
}
