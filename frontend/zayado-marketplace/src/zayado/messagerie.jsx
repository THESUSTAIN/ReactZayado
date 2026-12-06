'use client';
/**
 * Offre Marketplace (2026-12-06) : détails d'un service et messagerie directe client ↔ boutique.
 * La messagerie est une option payante du vendeur : le bouton n'apparaît que si le serveur renvoie
 * « contact_direct », et le serveur refuse de toute façon l'envoi si l'option n'est pas active.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useSelector } from 'react-redux';
import { Alert, Empty, Spin, message as toast } from 'antd';
import http from '~/services/httpService';
import EspaceCompte from '~/zayado/EspaceCompte';
import { messageErreur } from '~/zayado/compte';

const MODALITES = { en_ligne: 'En ligne (visio, téléphone)', sur_place: 'Sur place, chez le prestataire', domicile: 'À domicile' };
const heure = (iso) =>
    iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

export function DetailsService({ service }) {
    if (!service) return null;
    const lignes = [
        service.modalite && ['Prestation', MODALITES[service.modalite] || service.modalite],
        service.duree_minutes && ['Durée', service.duree_minutes >= 60 && service.duree_minutes % 60 === 0
            ? `${service.duree_minutes / 60} h` : `${service.duree_minutes} min`],
        service.zone && ['Zone', service.zone],
    ].filter(Boolean);
    if (!lignes.length) return null;
    return (
        <ul className="zy-service-details" data-testid="mp-service-details">
            {lignes.map(([k, v]) => (
                <li key={k}>
                    <strong>{k} :</strong> {v}
                </li>
            ))}
        </ul>
    );
}

/** Bouton « Contacter le vendeur » d'une fiche ou d'une boutique. */
export function ContacterVendeur({ produitId, boutiqueSlug, boutique }) {
    const { isLoggedIn } = useSelector(({ user }) => user);
    const router = useRouter();
    const chemin = usePathname();
    const [ouvert, setOuvert] = useState(false);
    const [texte, setTexte] = useState('');
    const [envoi, setEnvoi] = useState(false);

    function ouvrir() {
        if (!isLoggedIn) {
            router.push(`/account/login?next=${encodeURIComponent(chemin)}`);
            return;
        }
        setOuvert(true);
    }

    async function envoyer() {
        setEnvoi(true);
        try {
            const { data } = await http.post('/marketplace/conversations', {
                produit_id: produitId || null,
                boutique: produitId ? null : boutiqueSlug,
                message: texte,
            });
            toast.success('Message envoyé');
            router.push(`/account/messages?c=${data.id}`);
        } catch (e) {
            toast.error(messageErreur(e));
        } finally {
            setEnvoi(false);
        }
    }

    if (!ouvert) {
        return (
            <div className="zy-contact">
                <button type="button" className="ps-btn ps-btn--outline" onClick={ouvrir} data-testid="mp-contacter-vendeur">
                    <i className="icon-bubble mr-2" /> Contacter {boutique ? `« ${boutique} »` : 'le vendeur'}
                </button>
            </div>
        );
    }
    return (
        <div className="zy-contact" data-testid="mp-contact-form">
            <textarea
                maxLength={2000}
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                placeholder="Votre question au vendeur (disponibilité, personnalisation, rendez-vous…)"
            />
            <div className="zy-contact__actions">
                <button type="button" className="ps-btn" disabled={envoi || !texte.trim()} onClick={envoyer}>
                    {envoi ? 'Envoi…' : 'Envoyer'}
                </button>
                <button type="button" className="ps-btn ps-btn--outline" onClick={() => setOuvert(false)}>
                    Annuler
                </button>
            </div>
        </div>
    );
}

function Fil({ id, onLu }) {
    const [data, setData] = useState(null);
    const [texte, setTexte] = useState('');
    const [envoi, setEnvoi] = useState(false);
    const bas = useRef(null);
    const lire = useCallback(
        () =>
            http
                .get(`/marketplace/conversations/${id}/messages`)
                .then(({ data: d }) => {
                    setData(d);
                    onLu && onLu();
                })
                .catch(() => setData({ erreur: true })),
        [id, onLu]
    );
    useEffect(() => {
        lire();
        const t = setInterval(lire, 5000);
        return () => clearInterval(t);
    }, [lire]);
    const nb = data?.items?.length || 0;
    useEffect(() => {
        if (bas.current) bas.current.scrollIntoView({ block: 'end' });
    }, [nb]);

    async function envoyer() {
        if (!texte.trim()) return;
        setEnvoi(true);
        try {
            await http.post(`/marketplace/conversations/${id}/messages`, { texte });
            setTexte('');
            await lire();
        } catch (e) {
            toast.error(messageErreur(e));
        } finally {
            setEnvoi(false);
        }
    }

    if (!data) return <Spin />;
    if (data.erreur) return <Alert type="error" showIcon message="Cette conversation est introuvable." />;
    const c = data.conversation;
    return (
        <div data-testid="mp-conversation">
            <h4>{c.boutique?.nom || 'Vendeur'}</h4>
            <p className="text-muted">{c.sujet}</p>
            <div className="zy-fil">
                {data.items.map((m) => (
                    <div key={m.id} className={`zy-bulle ${m.moi ? 'moi' : ''}`}>
                        {m.texte}
                        <small>{heure(m.cree_le)}</small>
                    </div>
                ))}
                <div ref={bas} />
            </div>
            {c.ouverte ? (
                <div className="zy-envoi">
                    <textarea
                        maxLength={2000}
                        value={texte}
                        onChange={(e) => setTexte(e.target.value)}
                        placeholder="Votre message…"
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                envoyer();
                            }
                        }}
                    />
                    <button type="button" className="ps-btn" disabled={envoi || !texte.trim()} onClick={envoyer} data-testid="mp-envoyer">
                        Envoyer
                    </button>
                </div>
            ) : (
                <Alert className="mt-3" type="info" showIcon message="Cette boutique ne propose plus la messagerie directe : l'historique reste consultable." />
            )}
        </div>
    );
}

/** Page « Mes messages » du client. */
export function MesMessages() {
    const params = useSearchParams();
    const router = useRouter();
    const [liste, setListe] = useState(null);
    const ouverte = params.get('c');
    const charger = useCallback(
        () =>
            http
                .get('/marketplace/conversations')
                .then(({ data }) => setListe(data.items))
                .catch(() => setListe([])),
        []
    );
    useEffect(() => {
        charger();
    }, [charger]);

    let contenu;
    if (!liste) contenu = <div className="text-center py-5"><Spin /></div>;
    else if (!liste.length)
        contenu = <Empty description="Aucun message pour l'instant. Vous pouvez écrire à une boutique depuis sa page ou une de ses fiches, quand elle propose la messagerie." />;
    else
        contenu = (
            <div className="zy-messagerie">
                <div>
                    {liste.map((c) => (
                        <button
                            key={c.id}
                            type="button"
                            className={`zy-conv ${c.id === ouverte ? 'actif' : ''}`}
                            onClick={() => router.replace(`/account/messages?c=${c.id}`)}
                            data-testid="mp-conversation-ligne">
                            <strong>{c.boutique?.nom || 'Vendeur'}</strong>
                            {c.non_lus > 0 && <span className="zy-pastille">{c.non_lus}</span>}
                            <p>{c.dernier_extrait}</p>
                        </button>
                    ))}
                </div>
                <div>{ouverte ? <Fil id={ouverte} onLu={charger} /> : <p className="text-muted">Choisissez une conversation.</p>}</div>
            </div>
        );
    return (
        <EspaceCompte>
            <h1 className="zy-titre-page">Mes messages</h1>
            {contenu}
        </EspaceCompte>
    );
}
