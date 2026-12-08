'use client';
/**
 * /espace-admin/page-builder : pages constructibles avec le Page Builder (vitrine, pages système, pages libres) et
 * paramètres du site, avec l'état de leur mise en page (Brouillon, En cours de modification, Publié, Archivé).
 * La rubrique Pages reste la seule à gérer titres, adresses, statuts et référencement.
 */
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Input, Segmented, Spin, Table, Tag } from 'antd';
import { Carte, EnTete, date, useApi } from './commun';
import { STATUTS } from '~/page-builder/editeur/PublishManager';

const lien = (cle) => `/page-builder?cle=${encodeURIComponent(cle)}`;

function Etat({ x }) {
    if (!x.builder_statut) return <Tag>Rendu d’origine</Tag>;
    const s = STATUTS[x.builder_statut] || STATUTS.brouillon;
    return <Tag color={s.couleur}>{s.libelle}</Tag>;
}

export default function ListePagesBuilder() {
    const { donnees, erreur } = useApi('/admin/marketplace/builder/pages');
    const [filtre, setFiltre] = useState('toutes');
    const [q, setQ] = useState('');
    const lignes = useMemo(() => {
        if (!donnees) return [];
        const vitrine = donnees.vitrine.map((v) => ({ ...v, groupe: 'Vitrine', nom: v.titre }));
        const pages = donnees.pages.map((p) => ({ ...p, groupe: p.systeme ? 'Page système' : 'Page libre', nom: p.titre, adresse: `/${p.slug}` }));
        return [...vitrine, ...pages]
            .filter((x) => filtre === 'toutes' || (filtre === 'vitrine' ? x.groupe === 'Vitrine' : filtre === 'systeme' ? x.groupe === 'Page système' : x.groupe === 'Page libre'))
            .filter((x) => !q || `${x.nom} ${x.adresse}`.toLowerCase().includes(q.toLowerCase()));
    }, [donnees, filtre, q]);
    return (
        <div data-testid="admin-page-builder">
            <EnTete titre="Page Builder" description="Mise en page visuelle de la vitrine : sections, widgets, templates et versions">
                <Link className="ps-btn" href={lien('site')} data-testid="builder-site"><i className="icon-cog" /> Paramètres du site</Link>
            </EnTete>
            <Carte>
                <div className="ps-section__header" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <Segmented value={filtre} onChange={setFiltre} options={[{ value: 'toutes', label: 'Toutes' }, { value: 'vitrine', label: 'Vitrine' }, { value: 'systeme', label: 'Pages système' }, { value: 'libres', label: 'Pages libres' }]} />
                    <Input allowClear placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="cle" dataSource={lignes} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 820 }}
                        columns={[
                            { title: 'Page', render: (_, x) => <Link href={lien(x.cle)} data-testid={`builder-lien-${x.cle}`}><strong>{x.groupe === 'Page système' ? <i className="icon-lock" /> : null} {x.nom}</strong></Link> },
                            { title: 'Type', dataIndex: 'groupe' },
                            { title: 'Adresse', dataIndex: 'adresse' },
                            { title: 'Mise en page', render: (_, x) => <Etat x={x} /> },
                            { title: 'Contenu', render: (_, x) => (x.builder_statut ? `${x.sections} section(s), ${x.widgets} widget(s)` : '—') },
                            { title: 'Modifiée le', render: (_, x) => (x.builder_maj_le ? date(x.builder_maj_le, true) : '—') },
                            { title: 'Actions', fixed: 'right', render: (_, x) => <Link className="ps-btn ps-btn--sm" href={lien(x.cle)}><i className="icon-pencil" /> Éditer</Link> },
                        ]} />
                ) : null}
            </Carte>
            <p className="zy-admin-note">Sans mise en page publiée, une page garde exactement son rendu d’origine. Archiver une mise en page y revient sans rien supprimer.</p>
        </div>
    );
}
