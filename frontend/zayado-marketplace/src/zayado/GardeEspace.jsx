'use client';
/**
 * Garde des espaces de la Marketplace (/espace-client, /espace-vendeur, /espace-admin).
 * Les droits viennent du serveur (GET /api/marketplace/moi → tableaux_de_bord) : un espace n'est ouvert que si le
 * serveur y donne accès. Sans session : connexion, puis retour ici. Session sans le droit : retour à l'accueil.
 * Ce contrôle n'est qu'un confort d'affichage : chaque appel d'API de l'espace est revérifié par le backend.
 */
import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { Spin, message } from 'antd';

export function accesEspace(user, espace) {
    return Boolean(user?.isLoggedIn && (user.tableauxDeBord || []).some((t) => t.profil === espace));
}

export default function GardeEspace({ espace, children }) {
    const user = useSelector(({ user: u }) => u);
    const router = useRouter();
    const chemin = usePathname();
    const autorise = accesEspace(user, espace);

    useEffect(() => {
        if (!user.verifie) return;
        if (!user.isLoggedIn) {
            const ici = `${chemin}${window.location.search}`;
            router.replace(`/account/login?next=${encodeURIComponent(ici)}`);
        } else if (!autorise) {
            message.warning("Cet espace n'est pas ouvert pour votre compte.");
            router.replace('/');
        }
    }, [user.verifie, user.isLoggedIn, autorise, chemin, router]);

    if (!user.verifie || !autorise) {
        return (
            <div className="container py-5 text-center" aria-busy="true" data-testid={`garde-${espace}`}>
                <Spin />
            </div>
        );
    }
    return children;
}
