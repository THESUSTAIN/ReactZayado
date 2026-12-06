'use client';
import React from 'react';
import Link from 'next/link';
import { EMAIL_CONTACT, LIENS_APP } from '~/zayado/config';
import { BoutonEspace, useProfils } from '~/zayado/acces';

const ETAPES = [
    {
        titre: 'Créez votre compte Zayado',
        points: ["Un seul compte Zayado pour la Marketplace et l'application (e-mail, Google ou Facebook).", "L'inscription est gratuite."],
        image: '/static/img/vendor/milestone-1.png',
    },
    {
        titre: "Demandez l'ouverture de votre boutique",
        points: [
            'Présentez votre boutique et vos coordonnées, acceptez le contrat vendeur.',
            "L'équipe Zayado valide votre boutique ; vous gardez votre accès acheteur.",
        ],
        image: '/static/img/vendor/milestone-2.png',
    },
    {
        titre: 'Présentez votre boutique et vos produits',
        points: [
            "Dans votre espace vendeur : nom de la boutique, présentation, photos, prix et stock de chaque produit.",
            'Vos fiches apparaissent sur la marketplace dès leur mise en ligne.',
        ],
        image: '/static/img/vendor/milestone-3.png',
    },
    {
        titre: 'Suivez vos ventes et vos reversements',
        points: [
            'Tableau de bord des ventes, suivi des commandes, alerte de stock bas.',
            "Demandez vos reversements depuis l'espace vendeur : après validation par l'équipe, le virement part sur votre IBAN (enregistré chiffré).",
        ],
        image: '/static/img/vendor/milestone-4.png',
    },
];

const QUESTIONS = [
    {
        q: 'Combien coûte la vente sur Zayado ?',
        r: "Une commission est prélevée sur chaque vente réellement payée. Son taux figure dans votre contrat vendeur et dans votre espace vendeur.",
    },
    {
        q: 'Comment suis-je payé ?',
        r: "Vous demandez un reversement depuis votre espace vendeur. L'équipe Zayado le valide puis effectue le virement sur votre IBAN.",
    },
    {
        q: 'Qui gère mes fiches produits ?',
        r: "Vous : titre, description, photos (JPG, PNG ou WebP, 5 Mo maximum chacune), prix, stock et rayon. Vous pouvez mettre une fiche en pause à tout moment.",
    },
    {
        q: 'Quelles conditions s’appliquent ?',
        r: null,
    },
];

export default function VendreSurZayado() {
    const { isLoggedIn, vendeurStatut } = useProfils();
    const action =
        vendeurStatut === 'actif' ? (
            <BoutonEspace espace="marketplace" chemin="/espace-vendeur" className="ps-btn ps-btn--lg">
                Ouvrir mon espace vendeur
            </BoutonEspace>
        ) : isLoggedIn ? (
            <Link href="/vendor/onboarding" className="ps-btn ps-btn--lg" data-testid="mp-devenir-vendeur">
                {vendeurStatut === 'aucun' ? "Demander l'ouverture de ma boutique" : 'Suivre ma demande'}
            </Link>
        ) : (
            <Link href="/account/register?profil=vendeur" className="ps-btn ps-btn--lg">
                Créer mon compte vendeur
            </Link>
        );

    return (
        <>
            <div className="ps-vendor-banner bg--cover" style={{ backgroundImage: "url('/static/img/bg/vendor.jpg')" }}>
                <div className="ps-vendor-banner">
                    <div className="container">
                        <h1 className="zy-banniere-titre">Vendez vos créations sur Zayado</h1>
                        {action}
                    </div>
                </div>
            </div>
            <div className="ps-section--vendor ps-vendor-milestone">
                <div className="container">
                    <div className="ps-section__header">
                        <p>Comment ça marche</p>
                        <h4>Quatre étapes pour ouvrir votre boutique</h4>
                    </div>
                    <div className="ps-section__content">
                        {ETAPES.map((e, i) => (
                            <div className={`ps-block--vendor-milestone${i % 2 ? ' reverse' : ''}`} key={e.titre}>
                                <div className="ps-block__left">
                                    <h4>{e.titre}</h4>
                                    <ul>
                                        {e.points.map((p) => (
                                            <li key={p}>{p}</li>
                                        ))}
                                    </ul>
                                </div>
                                <div className="ps-block__right">
                                    <img src={e.image} alt="" loading="lazy" />
                                </div>
                                <div className="ps-block__number">
                                    <span>{i + 1}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="ps-section--vendor ps-vendor-faqs">
                <div className="container">
                    <div className="ps-section__header">
                        <p>Questions fréquentes</p>
                        <h4>Vendre sur Zayado</h4>
                    </div>
                    <div className="ps-section__content">
                        <div className="row">
                            {QUESTIONS.map((x) => (
                                <div className="col-xl-6 col-lg-6 col-md-6 col-sm-12 col-12" key={x.q}>
                                    <figure>
                                        <figcaption>{x.q}</figcaption>
                                        <p>
                                            {x.r || (
                                                <>
                                                    Le <a href={LIENS_APP.contratVendeur}>contrat de partenariat vendeur</a>,
                                                    les <a href={LIENS_APP.cgv}>conditions générales de vente</a> et la{' '}
                                                    <a href={LIENS_APP.confidentialite}>politique de confidentialité</a>.
                                                </>
                                            )}
                                        </p>
                                    </figure>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="ps-section__footer">
                        <p>Une autre question ?</p>
                        <a className="ps-btn" href={`mailto:${EMAIL_CONTACT}`}>
                            Nous écrire
                        </a>
                    </div>
                </div>
            </div>
        </>
    );
}
