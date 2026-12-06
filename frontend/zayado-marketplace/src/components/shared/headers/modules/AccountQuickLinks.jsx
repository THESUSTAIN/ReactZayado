import React from 'react';
import { useDispatch } from 'react-redux';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { reset } from '~/redux/features/userSlide';
import { deconnexion } from '~/zayado/compte';
import { BoutonEspace, SelecteurProfil, useProfils } from '~/zayado/acces';

const liensCompte = [
    { text: 'Mon compte', url: '/account/user-information' },
    { text: 'Mes commandes', url: '/account/orders' },
    { text: 'Mes favoris', url: '/account/wishlist' },
    { text: 'Comparateur', url: '/account/compare' },
    { text: 'Mon panier', url: '/account/shopping-cart' },
];

const AccountQuickLinks = () => {
    const dispatch = useDispatch();
    const router = useRouter();
    const { isLoggedIn, email, vendeurStatut, tableauxDeBord = [] } = useProfils();

    const handleLogout = (e) => {
        e.preventDefault();
        deconnexion();
        dispatch(reset());
        router.push('/');
    };

    if (isLoggedIn) {
        return (
            <div className="ps-block--user-account">
                <i className="icon-user" />
                <div className="ps-block__content">
                    <ul className="ps-list--arrow">
                        <li className="zy-compte-email" title={email}>{email}</li>
                        {liensCompte.map((item) => (
                            <li key={item.url}>
                                <Link href={item.url}>{item.text}</Link>
                            </li>
                        ))}
                        {vendeurStatut !== 'actif' && (
                            <li>
                                <Link href="/vendor/onboarding">{vendeurStatut === 'aucun' ? 'Vendre sur Zayado' : 'Ma boutique'}</Link>
                            </li>
                        )}
                        {tableauxDeBord.length > 1 && (
                            <li className="zy-compte-email" aria-hidden="true">
                                Changer de profil
                            </li>
                        )}
                        <SelecteurProfil variante="elements" />
                        <li>
                            <BoutonEspace espace="app" chemin="/" className="" testid="mp-vers-app">
                                Accéder à Zayado App
                            </BoutonEspace>
                        </li>
                        <li className="ps-block__footer">
                            <a href="#" onClick={handleLogout}>
                                Se déconnecter
                            </a>
                        </li>
                    </ul>
                </div>
            </div>
        );
    }
    return (
        <div className="ps-block--user-header">
            <div className="ps-block__left">
                <i className="icon-user" />
            </div>
            <div className="ps-block__right">
                <Link href="/account/login">Se connecter</Link>
                <Link href="/account/register">Créer un compte</Link>
            </div>
        </div>
    );
};

export default AccountQuickLinks;
