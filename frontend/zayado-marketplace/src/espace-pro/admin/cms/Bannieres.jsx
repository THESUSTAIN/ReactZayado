'use client';
/**
 * CMS · Bannières de la vitrine (GET/POST/PUT/DELETE /admin/marketplace/cms/bannieres) : emplacement, image (ordinateur
 * et mobile), textes, lien, ordre, statut et période d'affichage. La vitrine lit GET /api/cms/bannieres (publiées, en période).
 */
import React, { useMemo, useState } from 'react';
import { Button, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Spin, Table } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, date, useApi } from '../commun';
import { ChampImage, OPTIONS_STATUT, agir, versIso, versLocal } from './outils';

export default function Bannieres() {
    const { donnees, erreur, recharger } = useApi('/admin/marketplace/cms/bannieres');
    const [filtre, setFiltre] = useState('');
    const [edition, setEdition] = useState(null); // null fermé · {} nouvelle · {id…} modification
    const [envoi, setEnvoi] = useState(false);
    const [form] = Form.useForm();
    const emplacements = donnees?.emplacements || {};
    const items = useMemo(() => (donnees?.items || []).filter((b) => !filtre || b.emplacement === filtre), [donnees, filtre]);

    const ouvrir = (b) => {
        form.resetFields();
        form.setFieldsValue(
            b
                ? { ...b, debut: versLocal(b.debut), fin: versLocal(b.fin) }
                : { emplacement: filtre || 'accueil_principal', statut: 'brouillon', ordre: 0 },
        );
        setEdition(b || {});
    };
    const enregistrer = async (v) => {
        setEnvoi(true);
        const corps = { ...v, debut: versIso(v.debut), fin: versIso(v.fin), ordre: v.ordre || 0 };
        const r = await agir(
            edition.id ? call(`/admin/marketplace/cms/bannieres/${edition.id}`, 'PUT', corps) : call('/admin/marketplace/cms/bannieres', 'POST', corps),
            edition.id ? 'Bannière mise à jour.' : 'Bannière créée.',
        );
        setEnvoi(false);
        if (r) {
            setEdition(null);
            recharger();
        }
    };
    const supprimer = async (b) => {
        if (await agir(call(`/admin/marketplace/cms/bannieres/${b.id}`, 'DELETE'), 'Bannière supprimée.')) recharger();
    };

    return (
        <div data-testid="admin-cms-bannieres">
            <EnTete titre="Bannières" description="Carrousels et visuels de la vitrine, par emplacement">
                <Button type="primary" onClick={() => ouvrir(null)} data-testid="banniere-nouvelle">
                    <i className="icon-plus" /> Nouvelle bannière
                </Button>
            </EnTete>
            <Carte>
                <div className="ps-section__header">
                    <Select value={filtre} onChange={setFiltre} style={{ minWidth: 300 }} data-testid="filtre-emplacement"
                        options={[{ value: '', label: 'Tous les emplacements' }, ...Object.entries(emplacements).map(([value, label]) => ({ value, label }))]} />
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="id" dataSource={items} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 900 }}
                        locale={{ emptyText: 'Aucune bannière.' }}
                        columns={[
                            { title: 'Visuel', dataIndex: 'image', width: 120, render: (i) => <img src={i} alt="" className="zy-cms-vignette" /> },
                            { title: 'Titre', dataIndex: 'titre', render: (t, b) => (<><strong>{t || '(sans titre)'}</strong><br /><small>{b.sous_titre}</small></>) },
                            { title: 'Emplacement', dataIndex: 'emplacement', render: (e) => emplacements[e] || e },
                            { title: 'Ordre', dataIndex: 'ordre', align: 'right' },
                            { title: 'Période', render: (_, b) => (b.debut || b.fin ? `${b.debut ? date(b.debut, true) : '…'} → ${b.fin ? date(b.fin, true) : '…'}` : 'Toujours') },
                            { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                            {
                                title: '', align: 'right', render: (_, b) => (
                                    <span style={{ whiteSpace: 'nowrap' }}>
                                        <Button size="small" onClick={() => ouvrir(b)} data-testid="banniere-modifier">Modifier</Button>{' '}
                                        <Popconfirm title="Supprimer cette bannière ?" okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimer(b)}>
                                            <Button size="small" danger data-testid="banniere-supprimer">Supprimer</Button>
                                        </Popconfirm>
                                    </span>
                                ),
                            },
                        ]} />
                ) : null}
            </Carte>
            <Modal open={!!edition} title={edition?.id ? 'Modifier la bannière' : 'Nouvelle bannière'} width={760} onCancel={() => setEdition(null)}
                okText="Enregistrer" cancelText="Annuler" confirmLoading={envoi} onOk={() => form.submit()} okButtonProps={{ 'data-testid': 'banniere-enregistrer' }} forceRender>
                <Form form={form} layout="vertical" onFinish={enregistrer} data-testid="form-banniere">
                    <Row gutter={16}>
                        <Col xs={24} md={12}>
                            <Form.Item name="emplacement" label="Emplacement" rules={[{ required: true }]}>
                                <Select options={Object.entries(emplacements).map(([value, label]) => ({ value, label }))} />
                            </Form.Item>
                        </Col>
                        <Col xs={12} md={6}>
                            <Form.Item name="statut" label="Statut">
                                <Select options={OPTIONS_STATUT} data-testid="banniere-statut" />
                            </Form.Item>
                        </Col>
                        <Col xs={12} md={6}>
                            <Form.Item name="ordre" label="Ordre">
                                <InputNumber min={0} max={9999} style={{ width: '100%' }} />
                            </Form.Item>
                        </Col>
                    </Row>
                    <Form.Item name="image" label="Image" rules={[{ required: true, message: 'Une image est obligatoire.' }]}>
                        <ChampImage testid="banniere-image" />
                    </Form.Item>
                    <Form.Item name="image_mobile" label="Image pour mobile (facultative)">
                        <ChampImage testid="banniere-image-mobile" />
                    </Form.Item>
                    <Row gutter={16}>
                        <Col xs={24} md={12}>
                            <Form.Item name="titre" label="Titre"><Input maxLength={160} data-testid="banniere-titre" /></Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                            <Form.Item name="sous_titre" label="Sous-titre"><Input maxLength={255} /></Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                            <Form.Item name="texte_bouton" label="Texte du bouton"><Input maxLength={60} placeholder="Découvrir" /></Form.Item>
                        </Col>
                        <Col xs={24} md={16}>
                            <Form.Item name="lien" label="Lien" extra="Une adresse du site (/shop…) ou https://…"><Input maxLength={500} data-testid="banniere-lien" /></Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                            <Form.Item name="debut" label="Afficher à partir du"><Input type="datetime-local" /></Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                            <Form.Item name="fin" label="Jusqu'au"><Input type="datetime-local" /></Form.Item>
                        </Col>
                    </Row>
                </Form>
            </Modal>
        </div>
    );
}
