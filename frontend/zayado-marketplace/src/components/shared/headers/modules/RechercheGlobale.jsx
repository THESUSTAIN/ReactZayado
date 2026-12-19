'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Recherche globale de la vitrine Zayado (2026-12-19) : services, pages, articles, produits et boutiques.
 * Ouvre /recherche?q=… ; sur les pages de la Marketplace, l'en-tête propose à la place « Rechercher dans la Marketplace ».
 */
export default function RechercheGlobale({ compacte = false, placeholder = 'Rechercher sur Zayado : services, articles, produits…' }) {
    const router = useRouter();
    const [mot, setMot] = useState('');
    function rechercher(e) {
        e.preventDefault();
        const q = mot.trim();
        router.push(q ? `/recherche?q=${encodeURIComponent(q)}` : '/recherche');
    }
    return (
        <form className={`zy-recherche-globale ${compacte ? 'zy-recherche-globale--compacte' : ''}`} onSubmit={rechercher} role="search" data-testid="recherche-globale">
            <input
                className="form-control"
                type="search"
                value={mot}
                onChange={(e) => setMot(e.target.value)}
                placeholder={placeholder}
                aria-label="Rechercher sur Zayado"
            />
            <button type="submit" aria-label="Lancer la recherche">
                <i className="icon-magnifier" />
            </button>
        </form>
    );
}
