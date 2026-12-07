'use client';
/**
 * Utilisateurs de la Marketplace (clients, vendeurs, administrateurs) : liste filtrée (GET /admin/marketplace/utilisateurs)
 * et création d'un compte (POST /admin/marketplace/utilisateurs). Les filtres vivent dans l'adresse (?q=&profil=&page=).
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button, Checkbox, Form, Input, Modal, Pagination, Select, Spin, Table, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, date, useApi } from './commun';

export const FILTRES_PROFIL = [
    ['tous', 'Tous les profils'],
    ['client', 'Clients'],
    ['client_retire', 'Accès client retiré'],
    ['vendeur', 'Vendeurs actifs'],
    ['vendeur_demande', 'Demandes vendeur'],
    ['vendeur_suspendu', 'Vendeurs suspendus ou retirés'],
    ['admin', 'Administrateurs'],
];

function Profils({ p }) {
    return (
        <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {p.client ? <Badge libelle="Client" ton="info" /> : <Badge libelle="Client retiré" ton="danger" />}
            {p.vendeur !== 'aucun' ? <Badge statut={p.vendeur} libelle={`Vendeur · ${(STATUT_V[p.vendeur] || p.vendeur).toLowerCase()}`} /> : null}
            {p.admin ? <Badge libelle="Admin" ton="or" /> : null}
        </span>
    );
}
const STATUT_V = { demande: 'Demande', actif: 'Actif', refuse: 'Refusé', suspendu: 'Suspendu', revoque: 'Retiré' };

function CreerCompte({ ouvert, fermer, cree }) {
    const [form] = Form.useForm();
    const [envoi, setEnvoi] = useState(false);
    const envoyer = async (v) => {
        setEnvoi(true);
        try {
            const r = await call('/admin/marketplace/utilisateurs', 'POST', { email: v.email, vendeur: !!v.vendeur, motif: v.motif || '' });
            message.success('Compte créé : la personne se connecte par lien e-mail ou Google.');
            form.resetFields();
            cree(r.user_id);
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi(false);
        }
    };
    return (
        <Modal open={ouvert} title="Créer un compte" onCancel={fermer} footer={null} destroyOnHidden>
            <p>Le compte est créé sans mot de passe. La personne se connecte avec un lien envoyé par e-mail, ou avec Google.</p>
            <Form form={form} layout="vertical" onFinish={envoyer} data-testid="form-creer-compte">
                <Form.Item name="email" label="Adresse e-mail" rules={[{ required: true, type: 'email', message: 'Adresse e-mail invalide.' }]}>
                    <Input autoComplete="off" data-testid="creer-email" />
                </Form.Item>
                <Form.Item name="vendeur" valuePropName="checked">
                    <Checkbox data-testid="creer-vendeur">Activer aussi le profil vendeur</Checkbox>
                </Form.Item>
                <Form.Item name="motif" label="Note interne (journal)">
                    <Input maxLength={500} />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={envoi} data-testid="creer-valider">
                    Créer le compte
                </Button>
            </Form>
        </Modal>
    );
}

export default function Utilisateurs() {
    const router = useRouter();
    const chemin = usePathname();
    const params = useSearchParams();
    const q = params.get('q') || '';
    const profil = params.get('profil') || 'tous';
    const page = Number(params.get('page') || 1);
    const [saisie, setSaisie] = useState(q);
    const [creation, setCreation] = useState(false);
    const url = `/admin/marketplace/utilisateurs?q=${encodeURIComponent(q)}&profil=${profil}&page=${page}`;
    const { donnees, erreur } = useApi(url);

    const aller = (maj) => {
        const p = new URLSearchParams({ q, profil, page: String(page), ...maj });
        if (!p.get('q')) p.delete('q');
        if (p.get('profil') === 'tous') p.delete('profil');
        if (p.get('page') === '1') p.delete('page');
        router.push(`${chemin}${p.toString() ? `?${p}` : ''}`);
    };

    const colonnes = [
        {
            title: 'Compte',
            dataIndex: 'email',
            render: (email, u) => (
                <Link href={`/espace-admin/utilisateurs/${u.user_id}`} data-testid="utilisateur-lien">
                    <strong>{email}</strong>
                    {u.boutique ? <div style={{ fontSize: 12, color: '#8a93a8' }}>{u.boutique}</div> : null}
                </Link>
            ),
        },
        { title: 'Profils', dataIndex: 'profils', render: (p) => <Profils p={p} /> },
        { title: 'Compte Zayado', dataIndex: 'bloque', render: (b) => (b ? <Badge libelle="Suspendu" ton="danger" /> : <Badge libelle="Actif" ton="success" />) },
        { title: 'Commandes', dataIndex: ['activite', 'commandes'], align: 'right' },
        { title: 'Ventes', dataIndex: ['activite', 'ventes'], align: 'right' },
        { title: 'Inscrit le', dataIndex: 'cree_le', render: (d) => date(d) },
        { title: 'Dernière connexion', dataIndex: 'derniere_connexion', render: (d) => date(d, true) },
    ];

    return (
        <div className="ps-items-listing" data-testid="admin-utilisateurs">
            <EnTete titre="Utilisateurs" description="Clients, vendeurs et administrateurs de la Marketplace">
                <Button type="primary" onClick={() => setCreation(true)} data-testid="ouvrir-creer-compte">
                    Créer un compte
                </Button>
            </EnTete>
            <Carte>
                <div className="ps-section__header">
                    <div className="ps-section__filter">
                        <Select value={profil} onChange={(v) => aller({ profil: v, page: '1' })} options={FILTRES_PROFIL.map(([value, label]) => ({ value, label }))}
                            style={{ minWidth: 240 }} data-testid="filtre-profil" />
                    </div>
                    <Input.Search
                        value={saisie}
                        onChange={(e) => setSaisie(e.target.value)}
                        onSearch={(v) => aller({ q: v.trim(), page: '1' })}
                        placeholder="Rechercher un e-mail (trouve aussi les comptes Zayado)"
                        allowClear
                        style={{ maxWidth: 420 }}
                        data-testid="recherche-utilisateur"
                    />
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <>
                        <Table rowKey="user_id" columns={colonnes} dataSource={donnees.items} pagination={false} scroll={{ x: 900 }}
                            locale={{ emptyText: 'Aucun compte ne correspond.' }} />
                        <div className="ps-section__footer">
                            <p>{donnees.total} compte(s)</p>
                            <Pagination current={donnees.page} pageSize={donnees.par_page} total={donnees.total} showSizeChanger={false}
                                onChange={(p) => aller({ page: String(p) })} />
                        </div>
                    </>
                ) : null}
            </Carte>
            <CreerCompte ouvert={creation} fermer={() => setCreation(false)} cree={(uid) => router.push(`/espace-admin/utilisateurs/${uid}`)} />
        </div>
    );
}
