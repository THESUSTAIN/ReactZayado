import React from 'react';
import Link from 'next/link';
import { ETAPES } from '~/zayado/commandes';
import { prix } from '~/zayado/format';
import { urlImage } from '~/services/zayado/catalogue';

const date = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/** Détail d'une commande : lignes groupées par boutique, état d'expédition, adresse, totaux. */
export default function DetailCommande({ commande }) {
    const boutiques = {};
    commande.lignes.forEach((l) => {
        (boutiques[l.boutique.slug] = boutiques[l.boutique.slug] || { ...l.boutique, lignes: [] }).lignes.push(l);
    });
    const a = commande.adresse || {};
    return (
        <div className="zy-commande">
            <p className="zy-commande__meta">
                Commande <strong>{commande.numero}</strong> du {date(commande.creee_le)} ·{' '}
                <span className={`zy-badge zy-badge--${commande.statut}`}>{commande.statut_libelle}</span>
                {commande.simulation && <span className="zy-badge"> paiement simulé (local)</span>}
            </p>
            {Object.values(boutiques).map((b) => {
                const etat = b.lignes[0];
                return (
                    <div className="zy-commande__boutique" key={b.slug}>
                        <div className="zy-commande__entete">
                            <Link href={`/store/${b.slug}`}>{b.nom}</Link>
                            <span className={`zy-badge zy-badge--${etat.statut}`}>{ETAPES[etat.statut] || etat.statut}</span>
                        </div>
                        {etat.numero_suivi && (
                            <p className="zy-note">
                                Suivi : {etat.transporteur} — <strong>{etat.numero_suivi}</strong>
                            </p>
                        )}
                        {b.lignes.map((l) => (
                            <div className="zy-recap__ligne" key={l.id}>
                                {l.image ? <img src={urlImage(l.image)} alt="" width="48" height="48" /> : <span />}
                                <span>
                                    <Link href={`/product/${l.produit_id}`}>{l.titre}</Link> <small>× {l.quantite}</small>
                                </span>
                                <strong>{prix(l.total)}</strong>
                            </div>
                        ))}
                    </div>
                );
            })}
            <div className="row mt-4">
                <div className="col-md-6">
                    <h4>Livraison</h4>
                    <p className="zy-texte-vendeur">
                        {[a.nom, a.adresse, a.complement, `${a.code_postal || ''} ${a.ville || ''}`.trim(), a.pays].filter(Boolean).join('\n')}
                    </p>
                </div>
                <div className="col-md-6">
                    <p className="zy-recap__total">
                        Sous-total <span>{prix(commande.sous_total)}</span>
                    </p>
                    <p className="zy-recap__total">
                        Livraison <span>{commande.frais_port ? prix(commande.frais_port) : 'Offerte'}</span>
                    </p>
                    <p className="zy-recap__total zy-recap__total--grand">
                        Total <span>{prix(commande.montant)}</span>
                    </p>
                </div>
            </div>
        </div>
    );
}
