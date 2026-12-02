'use client';
import React, { useState } from 'react';
import { useDebounce } from 'ahooks';
import StoreItems from '~/components/partials/stores/StoreItems';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';

export default function StoreListPage() {
    const [mot, setMot] = useState('');
    const recherche = useDebounce(mot.trim(), { wait: 300 });
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--single ps-page--vendor">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Boutiques' }]} />
                <section className="ps-store-list">
                    <div className="container">
                        <div className="ps-section__header">
                            <h1 className="zy-titre-page">Les boutiques</h1>
                        </div>
                        <div className="ps-section__content">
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
                            <StoreItems recherche={recherche} />
                        </div>
                    </div>
                </section>
            </div>
        </PageContainer>
    );
}
