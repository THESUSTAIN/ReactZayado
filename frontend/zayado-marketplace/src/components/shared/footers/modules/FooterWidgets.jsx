'use client';
import React from 'react';
import Link from 'next/link';
import { EMAIL_CONTACT, LIENS_APP, URL_APP } from '~/zayado/config';
import { ReseauxSociaux, useSite } from '~/page-builder/rendu/Site';

// Informations de contact : Paramètres du site du Page Builder si publiées, sinon valeurs d'origine.
const FooterWidgets = () => {
    const pied = useSite().pied || {};
    const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(pied.email || '') ? pied.email : EMAIL_CONTACT;
    return (
    <div className="ps-footer__widgets">
        <aside className="widget widget_footer widget_contact-us">
            <h4 className="widget-title">Nous contacter</h4>
            <div className="widget_content">
                <p>{pied.texte_contact || 'Une question sur une commande ou une boutique ?'}</p>
                <p>
                    <a href={`mailto:${email}`}>{email}</a>
                </p>
                {pied.telephone ? (
                    <p>
                        <a href={`tel:${pied.telephone.replace(/[^+\d]/g, '')}`}>{pied.telephone}</a>
                    </p>
                ) : null}
                {pied.adresse ? <p>{pied.adresse}</p> : null}
                <ReseauxSociaux />
            </div>
        </aside>
        <aside className="widget widget_footer">
            <h4 className="widget-title">Informations légales</h4>
            <ul className="ps-list--link">
                <li>
                    <a href={LIENS_APP.mentions}>Mentions légales</a>
                </li>
                <li>
                    <a href={LIENS_APP.cgv}>Conditions générales de vente</a>
                </li>
                <li>
                    <a href={LIENS_APP.conditions}>Conditions d'utilisation</a>
                </li>
                <li>
                    <a href={LIENS_APP.confidentialite}>Politique de confidentialité</a>
                </li>
            </ul>
        </aside>
        <aside className="widget widget_footer">
            <h4 className="widget-title">Nos services</h4>
            <ul className="ps-list--link">
                <li>
                    <Link href="/visionact">VisionAct, le copilote IA</Link>
                </li>
                <li>
                    <Link href="/reserver-echange">Être accompagné</Link>
                </li>
                <li>
                    <Link href="/#delegation">Délégation et équipe Zayado</Link>
                </li>
                <li>
                    <Link href="/diagnostic-equilibre">Repos et équilibre</Link>
                </li>
                <li>
                    <Link href="/#sejours">Séjours de repos (bientôt)</Link>
                </li>
            </ul>
        </aside>
        <aside className="widget widget_footer">
            <h4 className="widget-title">Marketplace</h4>
            <ul className="ps-list--link">
                <li>
                    <Link href="/marketplace">Accueil de la Marketplace</Link>
                </li>
                <li>
                    <Link href="/shop">Tous les produits</Link>
                </li>
                <li>
                    <Link href="/stores">Les boutiques</Link>
                </li>
                <li>
                    <Link href="/vendor/become-a-vendor">Vendre sur Zayado</Link>
                </li>
            </ul>
        </aside>
        <aside className="widget widget_footer">
            <h4 className="widget-title">Zayado</h4>
            <ul className="ps-list--link">
                <li>
                    <Link href="/a-propos">À propos</Link>
                </li>
                <li>
                    <Link href="/blog">Le blog</Link>
                </li>
                <li>
                    <Link href="/recherche">Rechercher sur Zayado</Link>
                </li>
                <li>
                    <Link href="/comment-fonctionne-zayado">Comment fonctionne la marketplace</Link>
                </li>
                <li>
                    <Link href="/faq">Questions fréquentes</Link>
                </li>
                <li>
                    <Link href="/contact">Contact</Link>
                </li>
            </ul>
        </aside>
        <aside className="widget widget_footer">
            <h4 className="widget-title">Mon compte</h4>
            <ul className="ps-list--link">
                <li>
                    <Link href="/account/user-information">Mon compte</Link>
                </li>
                <li>
                    <Link href="/account/orders">Mes commandes</Link>
                </li>
                <li>
                    <Link href="/account/shopping-cart">Mon panier</Link>
                </li>
                <li>
                    <Link href="/account/wishlist">Mes favoris</Link>
                </li>
                <li>
                    <a href={URL_APP}>Application Zayado</a>
                </li>
            </ul>
        </aside>
    </div>
    );
};

export default FooterWidgets;
