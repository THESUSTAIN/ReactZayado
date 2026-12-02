'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

const PanelSearch = () => {
    const [mot, setMot] = useState('');
    const router = useRouter();
    function rechercher(e) {
        e.preventDefault();
        if (mot.trim()) router.push(`/search?keyword=${encodeURIComponent(mot.trim())}`);
    }
    return (
        <div className="ps-panel__search-results">
            <form className="ps-form--search-mobile" onSubmit={rechercher} role="search">
                <div className="form-group--nest">
                    <input
                        className="form-control"
                        type="search"
                        value={mot}
                        placeholder="Rechercher un produit…"
                        aria-label="Rechercher un produit"
                        onChange={(e) => setMot(e.target.value)}
                    />
                    <button type="submit" aria-label="Rechercher">
                        <i className="icon-magnifier" />
                    </button>
                </div>
            </form>
        </div>
    );
};

export default PanelSearch;
