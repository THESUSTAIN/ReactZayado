'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/** Bandeau d'accueil : message de marque et recherche, sans promotion inventée. */
export default function HeroZayado() {
    const router = useRouter();
    const [mot, setMot] = useState('');
    function rechercher(e) {
        e.preventDefault();
        router.push(mot.trim() ? `/search?keyword=${encodeURIComponent(mot.trim())}` : '/shop');
    }
    return (
        <section className="zy-hero" aria-labelledby="zy-hero-titre">
            <div className="ps-container">
                <div className="zy-hero__contenu">
                    <p className="zy-hero__surtitre">Zayado Marketplace</p>
                    <h1 id="zy-hero-titre">Des produits choisis, vendus par des boutiques indépendantes</h1>
                    <p className="zy-hero__texte">
                        Parcourez les créations des vendeurs de la communauté Zayado et commandez directement
                        auprès de leurs boutiques.
                    </p>
                    <form className="zy-hero__recherche" onSubmit={rechercher} role="search">
                        <input
                            type="search"
                            value={mot}
                            onChange={(e) => setMot(e.target.value)}
                            placeholder="Que recherchez-vous ?"
                            aria-label="Rechercher un produit"
                        />
                        <button type="submit" className="ps-btn">
                            Rechercher
                        </button>
                    </form>
                    <div className="zy-hero__liens">
                        <Link href="/shop">Voir tous les produits</Link>
                        <Link href="/stores">Découvrir les boutiques</Link>
                    </div>
                </div>
            </div>
        </section>
    );
}
