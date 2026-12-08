'use client';
/**
 * Module métier « Liste des boutiques » (/stores) : recherche et cartes des boutiques ayant des fiches en ligne.
 * Réglage du Page Builder : champ de recherche affiché ou non. Réglages vides : rendu d'origine à l'identique.
 */
import React, { useState } from 'react';
import { useDebounce } from 'ahooks';
import StoreItems from '~/components/partials/stores/StoreItems';

export default function ModuleBoutiques({ reglages = {}, titre = true }) {
    const [mot, setMot] = useState('');
    const recherche = useDebounce(mot.trim(), { wait: 300 });
    return (
        <section className="ps-store-list">
            <div className="container">
                {titre ? (
                    <div className="ps-section__header">
                        <h1 className="zy-titre-page">Les boutiques</h1>
                    </div>
                ) : null}
                <div className="ps-section__content">
                    {reglages.recherche === false ? null : (
                        <div className="ps-section__search row">
                            <div className="col-md-4">
                                <div className="form-group">
                                    <button type="button" aria-hidden="true" tabIndex={-1}>
                                        <i className="icon-magnifier" />
                                    </button>
                                    <input
                                        className="form-control"
                                        type="search"
                                        value={mot}
                                        onChange={(e) => setMot(e.target.value)}
                                        placeholder="Rechercher une boutique…"
                                        aria-label="Rechercher une boutique"
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                    <StoreItems recherche={recherche} colonnes={Number(reglages.colonnes) || 3} />
                </div>
            </div>
        </section>
    );
}
