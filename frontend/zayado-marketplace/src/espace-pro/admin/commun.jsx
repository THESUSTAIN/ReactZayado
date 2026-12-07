'use client';
/**
 * Briques communes de l'administration Marketplace (/espace-admin) : formats, badges de statut, chargement,
 * en-tête de page (header--dashboard du modèle Martfury Admin) et fenêtre de motif.
 * Chaque appel passe par ~/espace-pro/lib/api (jeton Marketplace) : le serveur revérifie le rôle ADMIN Marketplace.
 */
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Input, Modal } from 'antd';
import { call } from '~/espace-pro/lib/api';

export const euros = (n) => Number(n || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export function date(iso, heure = false) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('fr-FR', heure ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'short' });
}

/** Libellé et couleur de chaque statut connu (comptes, vendeurs, boutiques, commandes, lignes, retraits, rendez-vous). */
export const STATUTS = {
    // vendeurs
    aucun: ['Aucun', ''],
    demande: ['Demande', 'warning'],
    actif: ['Actif', 'success'],
    refuse: ['Refusé', 'danger'],
    suspendu: ['Suspendu', 'danger'],
    revoque: ['Retiré', 'danger'],
    // boutiques
    active: ['Active', 'success'],
    suspendue: ['Suspendue', 'danger'],
    // commandes
    pending: ['En attente de paiement', ''],
    open: ['En attente de paiement', ''],
    paid: ['Payée', 'success'],
    failed: ['Paiement refusé', 'danger'],
    canceled: ['Paiement annulé', ''],
    expired: ['Paiement expiré', ''],
    a_verifier: ['À vérifier', 'warning'],
    refunded: ['Remboursée', 'info'],
    partially_refunded: ['Remboursée en partie', 'info'],
    // lignes
    attente_paiement: ['En attente de paiement', ''],
    a_preparer: ['À préparer', 'warning'],
    expediee: ['Expédiée', 'info'],
    livree: ['Livrée', 'success'],
    annulee: ['Annulée', 'danger'],
    remboursee: ['Remboursée', 'info'],
    // retraits
    valide: ['Validé', 'info'],
    paye: ['Payé', 'success'],
    // rendez-vous
    en_attente: ['En attente', 'warning'],
    confirme: ['Confirmé', 'success'],
    annule: ['Annulé', 'danger'],
    realise: ['Réalisé', 'info'],
    // fiches produit
    publie: ['Publié', 'success'],
    en_attente_verif: ['En vérification', 'warning'],
    brouillon: ['Brouillon', ''],
    archive: ['Archivé', ''],
    pause: ['En pause', ''],
};

export function Badge({ statut, libelle, ton }) {
    const [l, t] = STATUTS[statut] || [statut || '—', ''];
    return <span className={`zy-statut ${ton ?? t}`}>{libelle || l}</span>;
}

/** Charge un chemin d'API ; recharger() relance. donnees = null pendant le chargement, false en cas d'erreur. */
export function useApi(chemin) {
    const [donnees, setDonnees] = useState(null);
    const [erreur, setErreur] = useState('');
    const recharger = useCallback(() => {
        if (!chemin) return;
        setErreur('');
        call(chemin)
            .then(setDonnees)
            .catch((e) => {
                setErreur(e.message);
                setDonnees(false);
            });
    }, [chemin]);
    useEffect(() => {
        recharger();
    }, [recharger]);
    return { donnees, erreur, recharger, setDonnees };
}

export function EnTete({ titre, description, retour, children }) {
    return (
        <header className="header--dashboard" data-testid="admin-entete">
            <div className="header__left">
                {retour ? (
                    <Link href={retour.href} className="header__site-link" style={{ textTransform: 'none', fontWeight: 500 }}>
                        <i className="icon-arrow-left" /> {retour.libelle}
                    </Link>
                ) : null}
                <h3>{titre}</h3>
                {description ? <p>{description}</p> : null}
            </div>
            <div className="header__right">{children}</div>
        </header>
    );
}

export function Carte({ titre, actions, children, testid, className = '' }) {
    return (
        <section className={`ps-card ${className}`} data-testid={testid}>
            {titre || actions ? (
                <div className="ps-card__header">
                    {titre ? <h4>{titre}</h4> : <span />}
                    {actions}
                </div>
            ) : null}
            {children}
        </section>
    );
}

export function Fiche({ lignes }) {
    return (
        <dl className="zy-admin-fiche">
            {lignes
                .filter(Boolean)
                .map(([dt, dd]) => (
                    <div className="zy-admin-ligne" key={dt}>
                        <dt>{dt}</dt>
                        <dd>{dd ?? '—'}</dd>
                    </div>
                ))}
        </dl>
    );
}

export function Journal({ items }) {
    if (!items?.length) return <p className="zy-admin-vide">Aucune action enregistrée.</p>;
    return (
        <ul className="zy-admin-journal" data-testid="admin-journal-liste">
            {items.map((j, i) => (
                <li key={j.id || i}>
                    <strong>{j.action}</strong> {j.detail ? <span>· {j.detail}</span> : null}
                    <small>
                        {date(j.le, true)}
                        {j.auteur ? ` · ${j.auteur}` : ''}
                    </small>
                </li>
            ))}
        </ul>
    );
}

/**
 * Demande un motif avant une action sensible. demanderMotif({ titre, texte, obligatoire }) → Promise<string|null>
 * (null si l'administrateur annule). Un seul composant <FenetreMotif /> par page.
 */
let ouvrirFenetre = null;
export function demanderMotif(options) {
    return new Promise((resolve) => (ouvrirFenetre ? ouvrirFenetre({ ...options, resolve }) : resolve(null)));
}

export function FenetreMotif() {
    const [etat, setEtat] = useState(null);
    const [motif, setMotif] = useState('');
    useEffect(() => {
        ouvrirFenetre = (o) => {
            setMotif('');
            setEtat(o);
        };
        return () => {
            ouvrirFenetre = null;
        };
    }, []);
    if (!etat) return null;
    const fermer = (valeur) => {
        etat.resolve(valeur);
        setEtat(null);
    };
    const manque = etat.obligatoire && motif.trim().length < (etat.minimum || 1);
    return (
        <Modal
            open
            title={etat.titre}
            okText={etat.bouton || 'Confirmer'}
            cancelText="Annuler"
            okButtonProps={{ disabled: manque, danger: etat.danger, 'data-testid': 'motif-confirmer' }}
            onOk={() => fermer(motif.trim())}
            onCancel={() => fermer(null)}>
            {etat.texte ? <p>{etat.texte}</p> : null}
            <Input.TextArea
                rows={3}
                maxLength={500}
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder={etat.obligatoire ? 'Motif (obligatoire)' : 'Motif (facultatif)'}
                data-testid="motif-texte"
            />
        </Modal>
    );
}
