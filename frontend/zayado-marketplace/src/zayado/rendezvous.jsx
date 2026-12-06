'use client';
/**
 * Prise de rendez-vous pour les services (2026-12-06).
 * Le client choisit un créneau libre (calculé par le serveur à partir des horaires du vendeur), le créneau lui est
 * réservé 30 minutes, puis il paie la commande : le rendez-vous est confirmé au paiement, libéré sinon.
 */
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useSelector } from 'react-redux';
import { Alert, Empty, Spin, message as toast, notification } from 'antd';
import http from '~/services/httpService';
import useEcomerce from '~/hooks/useEcomerce';
import EspaceCompte from '~/zayado/EspaceCompte';
import { messageErreur } from '~/zayado/compte';

/** Ce service se réserve sur un créneau : l'ajout direct au panier est remplacé par le choix du créneau. */
export const exigeCreneau = (product) => Boolean(product?.zy_type === 'service' && product?.zy_service?.rdv);

const JOURS_COURTS = { lundi: 'lun.', mardi: 'mar.', mercredi: 'mer.', jeudi: 'jeu.', vendredi: 'ven.', samedi: 'sam.', dimanche: 'dim.' };
const dateCourte = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const ajouterJours = (iso, n) => {
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
};

/** Sélecteur de créneau d'une fiche service (remplace « Ajouter au panier »). */
export function ChoixCreneau({ product }) {
    const { isLoggedIn } = useSelector(({ user }) => user);
    const cartItems = useSelector(({ ecomerce }) => ecomerce.cartItems) || [];
    const { remplacer } = useEcomerce();
    const router = useRouter();
    const chemin = usePathname();
    const [du, setDu] = useState('');
    const [data, setData] = useState(null);
    const [jour, setJour] = useState(null);
    const [choix, setChoix] = useState(null);
    const [note, setNote] = useState('');
    const [envoi, setEnvoi] = useState(false);

    const charger = useCallback(() => {
        setData(null);
        http.get(`/catalogue/produits/${product.id}/creneaux`, { params: { du: du || undefined, jours: 7 } })
            .then(({ data: d }) => {
                setData(d);
                const premier = d.jours.find((j) => j.creneaux.length);
                setJour(premier ? premier.date : d.jours[0]?.date || null);
            })
            .catch((e) => setData({ erreur: messageErreur(e) }));
    }, [product.id, du]);
    useEffect(() => {
        charger();
    }, [charger]);

    async function reserver() {
        if (!isLoggedIn) {
            router.push(`/account/login?next=${encodeURIComponent(chemin)}`);
            return;
        }
        setEnvoi(true);
        try {
            const { data: r } = await http.post('/marketplace/rendez-vous', { produit_id: product.id, debut: choix.debut, note });
            // Un seul créneau par service dans le panier : la ligne précédente (s'il y en a une) est remplacée.
            remplacer(
                [...cartItems.filter((i) => i.id !== product.id), { id: product.id, quantity: 1, rendez_vous_id: r.id, creneau: r.debut_local }],
                'cart'
            );
            notification.success({
                message: 'Créneau réservé pour vous',
                description: `${r.debut_local} : il vous est gardé ${r.minutes_pour_payer} minutes, le temps de payer la commande.`,
                duration: 6,
            });
            router.push('/account/checkout');
        } catch (e) {
            toast.error(messageErreur(e));
            charger();
        } finally {
            setEnvoi(false);
        }
    }

    if (!data) return <div className="zy-creneaux text-center py-3"><Spin /></div>;
    if (data.erreur) return <Alert className="zy-creneaux" type="warning" showIcon message={data.erreur} />;
    const aujourdhui = new Date().toISOString().slice(0, 10);
    const debutSemaine = data.jours[0]?.date;
    const duJour = data.jours.find((j) => j.date === jour);
    const aucun = data.jours.every((j) => !j.creneaux.length);
    const finHorizon = data.jours.length < 7;
    return (
        <div className="zy-creneaux" id="creneaux" data-testid="mp-creneaux">
            <h4>Choisissez votre créneau</h4>
            <div className="zy-creneaux__semaine">
                <button type="button" className="zy-creneaux__nav" aria-label="Semaine précédente" disabled={!debutSemaine || debutSemaine <= aujourdhui}
                    onClick={() => setDu(ajouterJours(debutSemaine, -7))}>‹</button>
                {data.jours.map((j) => (
                    <button key={j.date} type="button" disabled={!j.creneaux.length}
                        className={`zy-creneaux__jour ${j.date === jour ? 'actif' : ''}`}
                        onClick={() => { setJour(j.date); setChoix(null); }} data-testid="mp-creneau-jour">
                        <span>{JOURS_COURTS[j.jour] || j.jour}</span>
                        <strong>{dateCourte(j.date)}</strong>
                        <small>{j.creneaux.length ? `${j.creneaux.length} dispo.` : '—'}</small>
                    </button>
                ))}
                <button type="button" className="zy-creneaux__nav" aria-label="Semaine suivante" disabled={finHorizon}
                    onClick={() => setDu(ajouterJours(debutSemaine, 7))}>›</button>
            </div>
            {aucun ? (
                <p className="text-muted">Aucun créneau libre cette semaine{finHorizon ? '' : ' : essayez la semaine suivante'}.</p>
            ) : (
                <div className="zy-creneaux__heures">
                    {(duJour?.creneaux || []).map((c) => (
                        <button key={c.debut} type="button" className={`zy-creneaux__heure ${choix?.debut === c.debut ? 'actif' : ''}`}
                            onClick={() => setChoix(c)} data-testid="mp-creneau">{c.libelle}</button>
                    ))}
                </div>
            )}
            {choix && (
                <div className="zy-creneaux__confirmer">
                    <textarea maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
                        placeholder="Un mot pour le prestataire (facultatif)" />
                    <button type="button" className="ps-btn" disabled={envoi} onClick={reserver} data-testid="mp-creneau-reserver">
                        {envoi ? 'Réservation…' : `Réserver le ${dateCourte(jour)} à ${choix.libelle} et payer`}
                    </button>
                </div>
            )}
            <p className="zy-creneaux__aide">
                Heures de {data.fuseau.replace('_', ' ')} · durée {data.duree_minutes} min. Le créneau vous est gardé 30 minutes pour payer ;
                il est confirmé au paiement.
            </p>
        </div>
    );
}

const STATUTS = {
    confirme: ['Confirmé', 'success'],
    en_attente: ['En attente de paiement', 'warning'],
    annule: ['Annulé', 'error'],
    realise: ['Réalisé', 'info'],
};
const MODALITES = { en_ligne: 'En ligne', sur_place: 'Sur place', domicile: 'À domicile' };

/** Page « Mes rendez-vous » du client. */
export function MesRendezVous() {
    const [liste, setListe] = useState(null);
    const [envoi, setEnvoi] = useState(null);
    const charger = useCallback(
        () => http.get('/marketplace/rendez-vous').then(({ data }) => setListe(data.items)).catch(() => setListe([])),
        []
    );
    useEffect(() => {
        charger();
    }, [charger]);

    async function annuler(r) {
        const motif = window.prompt('Annuler ce rendez-vous ? Vous pouvez indiquer un motif pour le prestataire :', '');
        if (motif === null) return;
        setEnvoi(r.id);
        try {
            await http.post(`/marketplace/rendez-vous/${r.id}/annuler`, { motif });
            toast.success('Rendez-vous annulé');
            charger();
        } catch (e) {
            toast.error(messageErreur(e));
        } finally {
            setEnvoi(null);
        }
    }

    const maintenant = new Date();
    const aVenir = (liste || []).filter((r) => new Date(r.fin) >= maintenant && r.statut !== 'annule');
    const autres = (liste || []).filter((r) => !aVenir.includes(r));
    const carte = (r) => {
        const [lib, ton] = STATUTS[r.statut] || [r.statut, 'default'];
        return (
            <div key={r.id} className="zy-rdv" data-testid="mp-rdv">
                <div className="zy-rdv__quand">{r.debut_local}</div>
                <div className="zy-rdv__quoi">
                    <Link href={`/product/${r.produit_id}`}><strong>{r.titre}</strong></Link>
                    <span className="text-muted"> · {r.boutique}{r.modalite ? ` · ${MODALITES[r.modalite] || r.modalite}` : ''}</span>
                    {r.statut === 'annule' && r.motif_annulation && (
                        <p className="text-muted">Annulé par {r.annule_par === 'vendeur' ? 'le prestataire' : 'vous'} : {r.motif_annulation}</p>
                    )}
                </div>
                <span className={`zy-rdv__statut ${ton}`}>{lib}</span>
                {['confirme', 'en_attente'].includes(r.statut) && new Date(r.debut) > maintenant && (
                    <button type="button" className="ps-btn ps-btn--outline ps-btn--sm" disabled={envoi === r.id} onClick={() => annuler(r)}
                        data-testid="mp-rdv-annuler">Annuler</button>
                )}
            </div>
        );
    };

    let contenu;
    if (!liste) contenu = <div className="text-center py-5"><Spin /></div>;
    else if (!liste.length)
        contenu = <Empty description="Aucun rendez-vous pour l'instant. Les services réservables proposent leurs créneaux sur leur fiche." />;
    else
        contenu = (
            <>
                <h4>À venir</h4>
                {aVenir.length ? aVenir.map(carte) : <p className="text-muted">Aucun rendez-vous à venir.</p>}
                {autres.length > 0 && (
                    <>
                        <h4 className="mt-4">Historique</h4>
                        {autres.map(carte)}
                    </>
                )}
                <p className="text-muted mt-3">
                    L'annulation en ligne est possible jusqu'au délai de prévenance du prestataire. Au-delà, écrivez-lui ou contactez Zayado.
                </p>
            </>
        );
    return (
        <EspaceCompte>
            <h1 className="zy-titre-page">Mes rendez-vous</h1>
            {contenu}
        </EspaceCompte>
    );
}
