'use client';
/** Journal d'activité de la Marketplace (GET /admin/marketplace/journal : 200 dernières actions d'administration). */
import React, { useMemo, useState } from 'react';
import { Input, Spin, Table } from 'antd';
import { Carte, EnTete, date, useApi } from './commun';

export default function JournalAdmin() {
    const { donnees, erreur } = useApi('/admin/marketplace/journal');
    const [q, setQ] = useState('');
    const items = useMemo(() => {
        const t = q.trim().toLowerCase();
        return (donnees?.items || []).filter((j) => !t || [j.action, j.auteur, j.cible, j.detail].some((x) => (x || '').toLowerCase().includes(t)));
    }, [donnees, q]);
    return (
        <div className="ps-items-listing" data-testid="admin-journal">
            <EnTete titre="Journal d'activité" description="Décisions et modifications faites par les administrateurs (200 dernières)" />
            <Carte>
                <div className="ps-section__header">
                    <span />
                    <Input.Search value={q} onChange={(e) => setQ(e.target.value)} placeholder="Action, auteur, compte ou détail" allowClear style={{ maxWidth: 360 }} />
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="id" dataSource={items} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 800 }} locale={{ emptyText: 'Aucune action.' }}
                        columns={[
                            { title: 'Le', dataIndex: 'le', render: (d) => date(d, true), width: 150 },
                            { title: 'Action', dataIndex: 'action', render: (a) => <strong>{a}</strong> },
                            { title: 'Par', dataIndex: 'auteur' },
                            { title: 'Cible', dataIndex: 'cible' },
                            { title: 'Détail', dataIndex: 'detail' },
                        ]} />
                ) : null}
            </Carte>
        </div>
    );
}
