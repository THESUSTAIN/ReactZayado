'use client';
/**
 * Fin d'une connexion Google / Facebook quand une étape reste à faire, ou en cas d'erreur.
 *   /auth/sso?erreur=<code>   message compréhensible et solution ;
 *   /auth/sso#ticket=…        création du compte (consentement + profil) ou liaison à un compte existant.
 * Le ticket (fragment, usage unique, 15 min) ne vaut que dans le navigateur qui a démarré la connexion.
 */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import { useRouter } from 'next/navigation';
import { Alert, Checkbox, Radio, Spin } from 'antd';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import { compteCharge } from '~/redux/features/userSlide';
import { connexion, creerDepuisTicket, lierTicket, lireTicket, messageErreur, moi } from '~/zayado/compte';
import { LIENS_APP } from '~/zayado/config';
import { retourInterne } from '~/components/partials/account/Login';

const NOMS = { google: 'Google', facebook: 'Facebook', microsoft: 'Microsoft', thesustain: 'TheSustain' };

const ERREURS_SSO = {
    annule: ["Connexion annulée", "Vous avez annulé la connexion. Vous pouvez réessayer ou utiliser un autre moyen."],
    lien_expire: ["Lien expiré", "La connexion a pris trop de temps ou ce lien a déjà servi. Recommencez la connexion."],
    navigateur_different: [
        "Navigateur différent",
        "Pour votre sécurité, terminez la connexion dans le navigateur où vous l'avez commencée (les cookies doivent être autorisés).",
    ],
    methode_desactivee: ["Connexion désactivée", "Ce moyen de connexion n'est pas proposé sur la Marketplace pour le moment. Choisissez-en un autre."],
    non_configure: ["Service indisponible", "Cette connexion n'est pas encore activée sur Zayado. Utilisez votre e-mail et votre mot de passe."],
    jeton_invalide: ["Connexion refusée", "La réponse du fournisseur n'a pas pu être vérifiée. Réessayez dans un instant."],
    echange_refuse: ["Connexion refusée", "Le fournisseur a refusé la connexion. Réessayez dans un instant."],
    email_non_verifie: [
        "Adresse e-mail non vérifiée",
        "Votre adresse e-mail n'est pas vérifiée chez ce fournisseur. Vérifiez-la, ou créez un compte avec votre e-mail.",
    ],
    email_absent: [
        "Adresse e-mail manquante",
        "Le fournisseur ne nous a pas transmis votre adresse e-mail. Autorisez son partage, ou créez un compte avec votre e-mail.",
    ],
    compte_suspendu: ["Compte suspendu", "Ce compte Zayado est suspendu. Écrivez à contact@zayado.net si vous pensez que c'est une erreur."],
    compte_introuvable: ["Compte introuvable", "Le compte relié à cette identité n'existe plus. Écrivez à contact@zayado.net."],
    indisponible: ["Service momentanément indisponible", "Le fournisseur ne répond pas. Réessayez dans quelques minutes."],
};

function Creation({ ticket, info }) {
    const dispatch = useDispatch();
    const router = useRouter();
    const [profil, setProfil] = useState(info.profil || 'client');
    const [accord, setAccord] = useState(false);
    const [envoi, setEnvoi] = useState(false);
    const [erreur, setErreur] = useState('');

    async function creer() {
        if (!accord) {
            setErreur("Acceptez les conditions d'utilisation et la politique de confidentialité pour continuer.");
            return;
        }
        setEnvoi(true);
        setErreur('');
        try {
            const r = await creerDepuisTicket(ticket, profil);
            dispatch(compteCharge(await moi()));
            router.replace(retourInterne(r.suite));
        } catch (e) {
            setEnvoi(false);
            setErreur(messageErreur(e));
        }
    }

    return (
        <div data-testid="mp-sso-creation">
            <h2>Créer votre compte Zayado</h2>
            <p>
                {NOMS[info.fournisseur]} nous a confirmé l'adresse <strong>{info.email}</strong>. Aucun compte Zayado
                n'existe encore pour cette adresse.
            </p>
            {erreur && <Alert type="error" showIcon message={erreur} className="mb-3" role="alert" />}
            <p className="mb-2">Je souhaite :</p>
            <Radio.Group value={profil} onChange={(e) => setProfil(e.target.value)} className="mb-3">
                <Radio value="client">Acheter sur la Marketplace</Radio>
                <Radio value="vendeur">Acheter et vendre mes produits</Radio>
            </Radio.Group>
            <div className="mb-4">
                <Checkbox checked={accord} onChange={(e) => setAccord(e.target.checked)} data-testid="mp-sso-consentement">
                    J'accepte la{' '}
                    <a href={LIENS_APP.confidentialite} target="_blank" rel="noreferrer">politique de confidentialité</a> et les{' '}
                    <a href={LIENS_APP.conditions} target="_blank" rel="noreferrer">conditions d'utilisation</a>.
                </Checkbox>
            </div>
            <button type="button" className="ps-btn" onClick={creer} disabled={envoi} data-testid="mp-sso-creer">
                {envoi ? 'Création…' : 'Créer mon compte'}
            </button>
        </div>
    );
}

function Liaison({ ticket, info }) {
    const dispatch = useDispatch();
    const router = useRouter();
    const { isLoggedIn, email } = useSelector(({ user }) => user);
    const [mdp, setMdp] = useState('');
    const [envoi, setEnvoi] = useState(false);
    const [erreur, setErreur] = useState('');

    async function lier(e) {
        e?.preventDefault();
        setEnvoi(true);
        setErreur('');
        try {
            if (!isLoggedIn) dispatch(compteCharge(await connexion(info.email, mdp)));
            const r = await lierTicket(ticket);
            router.replace(retourInterne(r.suite));
        } catch (err) {
            setEnvoi(false);
            setErreur(messageErreur(err, 'Liaison impossible. Réessayez.'));
        }
    }

    return (
        <div data-testid="mp-sso-liaison">
            <h2>Relier {NOMS[info.fournisseur]} à votre compte Zayado</h2>
            <p>
                Un compte Zayado existe déjà pour <strong>{info.email}</strong>. Pour votre sécurité, prouvez qu'il
                s'agit bien de vous une seule fois : ensuite, {NOMS[info.fournisseur]} ouvrira directement ce compte.
            </p>
            {erreur && <Alert type="error" showIcon message={erreur} className="mb-3" role="alert" />}
            {isLoggedIn ? (
                <button type="button" className="ps-btn" onClick={lier} disabled={envoi} data-testid="mp-sso-lier">
                    {envoi ? 'Liaison…' : `Relier à mon compte (${email})`}
                </button>
            ) : (
                <form onSubmit={lier} className="zy-sso-liaison">
                    <input
                        type="password"
                        className="form-control mb-3"
                        autoComplete="current-password"
                        placeholder="Mot de passe de votre compte Zayado"
                        aria-label="Mot de passe"
                        value={mdp}
                        onChange={(e) => setMdp(e.target.value)}
                        data-testid="mp-sso-mdp"
                        required
                    />
                    <button type="submit" className="ps-btn" disabled={envoi || !mdp} data-testid="mp-sso-lier">
                        {envoi ? 'Vérification…' : 'Se connecter et relier'}
                    </button>{' '}
                    <a href={LIENS_APP.motDePasseOublie} className="zy-lien-oubli">
                        Pas de mot de passe ? Recevez un lien de connexion
                    </a>
                </form>
            )}
        </div>
    );
}

export default function SsoPage() {
    const [etat, setEtat] = useState({ charge: false });
    const fait = useRef(false);

    useEffect(() => {
        if (fait.current) return;
        fait.current = true;
        const erreur = new URLSearchParams(window.location.search).get('erreur');
        const ticket = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('ticket');
        if (ticket) window.history.replaceState(null, '', '/auth/sso');
        if (erreur || !ticket) {
            setEtat({ charge: true, erreur: ERREURS_SSO[erreur] || ERREURS_SSO.lien_expire });
            return;
        }
        lireTicket(ticket)
            .then((info) => setEtat({ charge: true, ticket, info }))
            .catch(() => setEtat({ charge: true, erreur: ERREURS_SSO.lien_expire }));
    }, []);

    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="container zy-auth-etat" data-testid="mp-sso-page">
                {!etat.charge && <Spin />}
                {etat.erreur && (
                    <div data-testid="mp-sso-erreur">
                        <h2>{etat.erreur[0]}</h2>
                        <p role="alert">{etat.erreur[1]}</p>
                        <Link className="ps-btn" href="/account/login">
                            Revenir à la connexion
                        </Link>
                    </div>
                )}
                {etat.info?.nature === 'creation' && <Creation ticket={etat.ticket} info={etat.info} />}
                {etat.info?.nature === 'liaison' && <Liaison ticket={etat.ticket} info={etat.info} />}
            </div>
        </PageContainer>
    );
}
