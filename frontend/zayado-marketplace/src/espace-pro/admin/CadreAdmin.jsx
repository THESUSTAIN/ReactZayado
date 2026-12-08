'use client';
/**
 * Cadre de l'administration Marketplace (/espace-admin/*), sur le modèle Martfury Admin (ContainerDefault :
 * .martfury-admin › .ps-main › barre latérale fixe + contenu) aux couleurs Zayado.
 * La garde (GardeEspace « admin ») couvre toutes les sous-pages : sans session → connexion puis retour,
 * sans le rôle ADMIN Marketplace → accueil. Chaque API revérifie le rôle côté serveur.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import GardeEspace from '~/zayado/GardeEspace';
import { deconnexion } from '~/zayado/compte';
import { reset } from '~/redux/features/userSlide';
import { call } from '~/espace-pro/lib/api';
import { FenetreMotif, euros } from './commun';

export const MENU_ADMIN = [
    { href: '/espace-admin', libelle: 'Tableau de bord', icone: 'icon-home', exact: true },
    { href: '/espace-admin/utilisateurs', libelle: 'Utilisateurs', icone: 'icon-users2', compteur: (s) => s?.vendeurs?.demande },
    { href: '/espace-admin/boutiques', libelle: 'Boutiques', icone: 'icon-store' },
    { href: '/espace-admin/commandes', libelle: 'Commandes', icone: 'icon-bag2', compteur: (s) => s?.commandes?.a_preparer },
    { href: '/espace-admin/portefeuilles', libelle: 'Portefeuilles', icone: 'icon-wallet' },
    { href: '/espace-admin/rendez-vous', libelle: 'Rendez-vous', icone: 'icon-calendar-full' },
    { href: '/espace-admin/journal', libelle: "Journal d'activité", icone: 'icon-history' },
    { titre: 'Contenus' },
    { href: '/espace-admin/cms/catalogue', libelle: 'Catalogue', icone: 'icon-database' },
    { href: '/espace-admin/cms/attributs', libelle: 'Attributs', icone: 'icon-tag' },
    { href: '/espace-admin/cms/bannieres', libelle: 'Bannières', icone: 'icon-picture' },
    { href: '/espace-admin/cms/articles', libelle: 'Blog', icone: 'icon-book' },
    { href: '/espace-admin/cms/pages', libelle: 'Pages', icone: 'icon-file-empty' },
    { href: '/espace-admin/page-builder', libelle: 'Page Builder', icone: 'icon-pencil-ruler' },
];

const testidMenu = (href) => href.replace('/espace-admin', '').replace(/^\//, '').replace(/\//g, '-') || 'tableau';

function actif(chemin, item) {
    return item.exact ? chemin === item.href : chemin === item.href || chemin.startsWith(`${item.href}/`);
}

function Barre({ synthese, surNavigation }) {
    const chemin = usePathname() || '';
    const router = useRouter();
    const dispatch = useDispatch();
    const { email, tableauxDeBord = [] } = useSelector(({ user }) => user);
    const nom = email ? email.split('@')[0] : '';
    const autres = tableauxDeBord.filter((t) => t.profil !== 'admin' && t.espace === 'marketplace');
    const quitter = () => {
        deconnexion();
        dispatch(reset());
        router.push('/');
    };
    return (
        <div className="ps-sidebar">
            <div className="ps-sidebar__top">
                <div className="ps-block--user-wellcome">
                    <div className="ps-block__left">
                        <img src="/static/img/logo-app.png" alt="Zayado" />
                    </div>
                    <div className="ps-block__right">
                        <p>
                            Administration Marketplace
                            <strong title={email || ''}>{nom}</strong>
                        </p>
                    </div>
                </div>
                <div className="ps-block--earning-count">
                    <small>Encaissé</small>
                    <h3 data-testid="admin-encaisse">{synthese ? euros(synthese.commandes?.chiffre_affaires) : '…'}</h3>
                </div>
            </div>
            <div className="ps-sidebar__content">
                <ul className="zy-admin-menu" data-testid="admin-menu">
                    {MENU_ADMIN.map((item) => {
                        if (item.titre) return <li key={item.titre} className="zy-admin-menu__titre">{item.titre}</li>;
                        const n = item.compteur ? item.compteur(synthese) : 0;
                        return (
                            <li key={item.href} className={actif(chemin, item) ? 'active' : ''}>
                                <Link href={item.href} onClick={surNavigation} data-testid={`admin-menu-${testidMenu(item.href)}`}>
                                    <i className={item.icone} />
                                    {item.libelle}
                                    {n ? <span className="menu__compteur">{n}</span> : null}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </div>
            <div className="ps-sidebar__footer">
                <ul className="zy-admin-menu zy-admin-menu--secondaire">
                    {autres.map((t) => (
                        <li key={t.profil}>
                            <Link href={t.chemin}>
                                <i className={t.profil === 'vendeur' ? 'icon-store' : 'icon-user'} /> Espace {t.libelle.toLowerCase()}
                            </Link>
                        </li>
                    ))}
                    <li>
                        <Link href="/account/user-information" data-testid="admin-profil">
                            <i className="icon-user" /> Mon profil
                        </Link>
                    </li>
                    <li>
                        <Link href="/" data-testid="admin-vers-marketplace">
                            <i className="icon-exit-right" /> Retour à la Marketplace
                        </Link>
                    </li>
                    <li>
                        <button type="button" onClick={quitter} data-testid="admin-deconnexion">
                            <i className="icon-exit" /> Se déconnecter
                        </button>
                    </li>
                </ul>
            </div>
        </div>
    );
}

function Cadre({ children }) {
    const [ouvert, setOuvert] = useState(false);
    const [synthese, setSynthese] = useState(null);
    const chemin = usePathname();
    useEffect(() => {
        call('/admin/marketplace/synthese').then(setSynthese).catch(() => setSynthese(null));
    }, [chemin]);
    return (
        <div className="martfury-admin" data-testid="admin-root">
            <header className="zy-admin-entete-mobile">
                <button type="button" onClick={() => setOuvert(true)} aria-label="Ouvrir le menu" data-testid="admin-menu-mobile">
                    <i className="icon-menu" />
                </button>
                <Link href="/espace-admin">
                    <img src="/static/img/logo-app.png" alt="Zayado" />
                </Link>
                <Link href="/" aria-label="Retour à la Marketplace" style={{ color: '#fff', fontSize: 20 }}>
                    <i className="icon-exit-right" />
                </Link>
            </header>
            {ouvert ? <div className="zy-admin-overlay" onClick={() => setOuvert(false)} /> : null}
            <aside className={`ps-drawer--mobile ${ouvert ? 'active' : ''}`} aria-hidden={!ouvert}>
                <Barre synthese={synthese} surNavigation={() => setOuvert(false)} />
            </aside>
            <main className="ps-main">
                <div className="ps-main__sidebar">
                    <Barre synthese={synthese} />
                </div>
                <div className="ps-main__wrapper">{children}</div>
            </main>
            <FenetreMotif />
        </div>
    );
}

export default function CadreAdmin({ children }) {
    return (
        <GardeEspace espace="admin">
            <Cadre>{children}</Cadre>
        </GardeEspace>
    );
}
