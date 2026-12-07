'use client';
/**
 * Boutiques de la Marketplace : liste (GET /admin/marketplace/boutiques) et fiche (GET/PUT /admin/marketplace/boutiques/{bid})
 * avec produits, commandes associées, suspension / réactivation (POST …/{bid}/suspendre|reactiver) et historique.
 */
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Col, Form, Input, Row, Segmented, Spin, Table, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, Fiche, Journal, date, euros, useApi } from './commun';

export function ListeBoutiques() {
    const { donnees, erreur } = useApi('/admin/marketplace/boutiques');
    const [statut, setStatut] = useState('toutes');
    const [q, setQ] = useState('');
    const items = useMemo(() => {
        const t = q.trim().toLowerCase();
        return (donnees?.items || []).filter(
            (b) => (statut === 'toutes' || b.statut === statut) && (!t || b.nom.toLowerCase().includes(t) || (b.vendeur_email || '').toLowerCase().includes(t)),
        );
    }, [donnees, statut, q]);
    return (
        <div className="ps-items-listing" data-testid="admin-boutiques">
            <EnTete titre="Boutiques" description="Toutes les boutiques des vendeurs, leurs statuts et leur activité" />
            <Carte>
                <div className="ps-section__header">
                    <Segmented value={statut} onChange={setStatut} data-testid="filtre-boutiques"
                        options={[{ value: 'toutes', label: 'Toutes' }, { value: 'active', label: 'Actives' }, { value: 'suspendue', label: 'Suspendues' }]} />
                    <Input.Search value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom de boutique ou e-mail du vendeur" allowClear style={{ maxWidth: 360 }} />
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="id" dataSource={items} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 800 }}
                        locale={{ emptyText: 'Aucune boutique.' }}
                        columns={[
                            { title: 'Boutique', dataIndex: 'nom', render: (n, b) => <Link href={`/espace-admin/boutiques/${b.id}`} data-testid="boutique-lien"><strong>{n}</strong></Link> },
                            { title: 'Vendeur', dataIndex: 'vendeur_email', render: (e, b) => <Link href={`/espace-admin/utilisateurs/${b.vendeur_id}`}>{e}</Link> },
                            { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                            { title: 'Principale', dataIndex: 'principale', render: (x) => (x ? 'Oui' : '') },
                            { title: 'Créée le', dataIndex: 'cree_le', render: (d) => date(d) },
                        ]} />
                ) : null}
            </Carte>
        </div>
    );
}

export function FicheBoutique({ bid }) {
    const { donnees: f, erreur, recharger } = useApi(`/admin/marketplace/boutiques/${bid}`);
    const [edition, setEdition] = useState(false);
    const [envoi, setEnvoi] = useState(false);
    const [form] = Form.useForm();

    if (f === null) return <Spin />;
    if (f === false) return <p className="zy-admin-vide" data-testid="fiche-erreur">{erreur}</p>;
    const b = f.boutique;

    const statut = async () => {
        const action = b.statut === 'active' ? 'suspendre' : 'reactiver';
        setEnvoi(true);
        try {
            await call(`/admin/marketplace/boutiques/${bid}/${action}`, 'POST');
            message.success(action === 'suspendre' ? 'Boutique suspendue : ses offres ne sont plus visibles.' : 'Boutique réactivée.');
            recharger();
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi(false);
        }
    };
    const enregistrer = async (v) => {
        setEnvoi(true);
        try {
            const r = await call(`/admin/marketplace/boutiques/${bid}`, 'PUT', v);
            message.success(r.modifies.length ? 'Boutique mise à jour.' : 'Aucune modification.');
            setEdition(false);
            recharger();
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi(false);
        }
    };
    const editer = () => {
        form.setFieldsValue({ nom: b.nom, description: b.description, email_contact: b.email_contact, telephone: b.telephone, site: b.site, logo: b.logo });
        setEdition(true);
    };

    return (
        <div data-testid="admin-fiche-boutique">
            <EnTete titre={b.nom} description={`Vendeur : ${f.vendeur.email} · créée le ${date(b.cree_le)}`} retour={{ href: '/espace-admin/boutiques', libelle: 'Boutiques' }}>
                <Badge statut={b.statut} />
                <Button danger={b.statut === 'active'} onClick={statut} loading={envoi && !edition} data-testid={`boutique-${b.statut === 'active' ? 'suspendre' : 'reactiver'}`}>
                    {b.statut === 'active' ? 'Suspendre' : 'Réactiver'}
                </Button>
            </EnTete>
            <Row gutter={[24, 0]}>
                <Col xs={24} xl={14}>
                    <Carte titre="Informations" testid="carte-boutique" actions={!edition ? <Button onClick={editer} data-testid="boutique-editer">Modifier</Button> : null}>
                        {edition ? (
                            <Form form={form} layout="vertical" onFinish={enregistrer} data-testid="form-boutique">
                                <Form.Item name="nom" label="Nom" rules={[{ required: true, min: 2, max: 160 }]}>
                                    <Input data-testid="boutique-nom" />
                                </Form.Item>
                                <Form.Item name="description" label="Description">
                                    <Input.TextArea rows={3} maxLength={2000} />
                                </Form.Item>
                                <Row gutter={16}>
                                    <Col xs={24} md={12}>
                                        <Form.Item name="email_contact" label="E-mail de contact" rules={[{ type: 'email', message: 'E-mail invalide.' }]}>
                                            <Input />
                                        </Form.Item>
                                    </Col>
                                    <Col xs={24} md={12}>
                                        <Form.Item name="telephone" label="Téléphone">
                                            <Input maxLength={40} />
                                        </Form.Item>
                                    </Col>
                                </Row>
                                <Form.Item name="site" label="Site web">
                                    <Input placeholder="https://…" />
                                </Form.Item>
                                <Form.Item name="logo" label="Logo (adresse de l'image)">
                                    <Input />
                                </Form.Item>
                                <Button type="primary" htmlType="submit" loading={envoi} data-testid="boutique-enregistrer">Enregistrer</Button>{' '}
                                <Button onClick={() => setEdition(false)}>Annuler</Button>
                            </Form>
                        ) : (
                            <Fiche lignes={[
                                ['Adresse publique', <a key="a" href={`/store/${b.slug}`} target="_blank" rel="noreferrer">/store/{b.slug}</a>],
                                ['Description', b.description || '—'],
                                ['E-mail de contact', b.email_contact || '—'],
                                ['Téléphone', b.telephone || '—'],
                                ['Site', b.site || '—'],
                                ['Boutique principale', b.principale ? 'Oui' : 'Non'],
                                ['Vendeur', <Link key="v" href={`/espace-admin/utilisateurs/${f.vendeur.id}`}>{f.vendeur.email} · <Badge statut={f.vendeur.statut} /></Link>],
                            ]} />
                        )}
                    </Carte>
                    <Carte titre={`Produits et services (${f.produits.length})`} testid="carte-produits">
                        <Table size="small" rowKey="id" dataSource={f.produits} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 600 }}
                            locale={{ emptyText: 'Aucune fiche.' }}
                            columns={[
                                { title: 'Titre', dataIndex: 'titre' },
                                { title: 'Type', dataIndex: 'type', render: (t) => (t === 'service' ? 'Service' : 'Produit') },
                                { title: 'Prix', dataIndex: 'prix', render: (p) => euros(p), align: 'right' },
                                { title: 'Stock', dataIndex: 'stock', align: 'right', render: (s) => (s ?? '—') },
                                { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s === 'en_attente' ? 'en_attente_verif' : s} /> },
                            ]} />
                    </Carte>
                    <Carte titre={`Commandes (${f.commandes.length}) · ${euros(f.chiffre_affaires)}`} testid="carte-commandes-boutique">
                        <Table size="small" rowKey="id" dataSource={f.commandes} pagination={{ pageSize: 10, hideOnSinglePage: true }}
                            locale={{ emptyText: 'Aucune commande payée.' }}
                            columns={[
                                { title: 'N°', dataIndex: 'numero', render: (n, c) => <Link href={`/espace-admin/commandes/${c.id}`}>{n}</Link> },
                                { title: 'Payée le', dataIndex: 'payee_le', render: (d) => date(d) },
                                { title: 'Articles', dataIndex: 'articles', align: 'right' },
                                { title: 'Montant', dataIndex: 'montant', render: (m) => euros(m), align: 'right' },
                                { title: 'Étapes', dataIndex: 'statuts', render: (s) => s.map((x) => <Badge key={x} statut={x} />) },
                            ]} />
                    </Carte>
                </Col>
                <Col xs={24} xl={10}>
                    <Carte titre="Historique" testid="carte-journal">
                        <Journal items={f.journal} />
                    </Carte>
                </Col>
            </Row>
        </div>
    );
}
