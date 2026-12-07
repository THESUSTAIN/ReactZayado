'use client';
/**
 * CMS · Attributs partagés (Couleur, Taille, Matière…) et leurs valeurs, proposés sur chaque fiche du catalogue.
 * API : GET/POST/PUT/DELETE /admin/marketplace/cms/attributs.
 */
import React, { useState } from 'react';
import { Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Spin, Table, Tag } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Carte, EnTete, useApi } from '../commun';
import { agir } from './outils';

const BASE = '/admin/marketplace/cms/attributs';

export default function Attributs() {
    const { donnees, erreur, recharger } = useApi(BASE);
    const [edition, setEdition] = useState(null);
    const [form] = Form.useForm();
    const ouvrir = (a) => {
        form.resetFields();
        form.setFieldsValue(a || { valeurs: [], ordre: 0 });
        setEdition(a || {});
    };
    const enregistrer = async (v) => {
        const corps = { ...v, ordre: v.ordre || 0, valeurs: v.valeurs || [] };
        const r = await agir(edition.id ? call(`${BASE}/${edition.id}`, 'PUT', corps) : call(BASE, 'POST', corps), 'Attribut enregistré.');
        if (r) {
            setEdition(null);
            recharger();
        }
    };
    const supprimer = async (a) => {
        if (await agir(call(`${BASE}/${a.id}`, 'DELETE'), 'Attribut supprimé.')) recharger();
    };
    return (
        <div data-testid="admin-cms-attributs">
            <EnTete titre="Attributs" description="Caractéristiques proposées sur les fiches (couleur, taille…) et leurs valeurs">
                <Button type="primary" onClick={() => ouvrir(null)} data-testid="attribut-nouveau"><i className="icon-plus" /> Nouvel attribut</Button>
            </EnTete>
            <Carte>
                <p className="zy-cms-aide">
                    Une fiche reprend un attribut avec ses propres valeurs ; supprimer un attribut ici ne modifie pas les fiches qui l&apos;utilisent déjà.
                </p>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="id" dataSource={donnees.items} pagination={false} locale={{ emptyText: 'Aucun attribut.' }} scroll={{ x: 600 }}
                        columns={[
                            { title: 'Attribut', dataIndex: 'nom', render: (n) => <strong>{n}</strong> },
                            { title: 'Valeurs', dataIndex: 'valeurs', render: (v) => (v.length ? v.map((x) => <Tag key={x}>{x}</Tag>) : '—') },
                            { title: 'Ordre', dataIndex: 'ordre', align: 'right' },
                            {
                                title: '', align: 'right', render: (_, a) => (
                                    <span style={{ whiteSpace: 'nowrap' }}>
                                        <Button size="small" onClick={() => ouvrir(a)} data-testid="attribut-modifier">Modifier</Button>{' '}
                                        <Popconfirm title={`Supprimer « ${a.nom} » ?`} okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimer(a)}>
                                            <Button size="small" danger data-testid="attribut-supprimer">Supprimer</Button>
                                        </Popconfirm>
                                    </span>
                                ),
                            },
                        ]} />
                ) : null}
            </Carte>
            <Modal open={!!edition} title={edition?.id ? "Modifier l'attribut" : 'Nouvel attribut'} onCancel={() => setEdition(null)}
                okText="Enregistrer" cancelText="Annuler" onOk={() => form.submit()} okButtonProps={{ 'data-testid': 'attribut-enregistrer' }} forceRender>
                <Form form={form} layout="vertical" onFinish={enregistrer} data-testid="form-attribut">
                    <Form.Item name="nom" label="Nom" rules={[{ required: true, max: 80 }]}><Input placeholder="Couleur" data-testid="attribut-nom" /></Form.Item>
                    <Form.Item name="valeurs" label="Valeurs" extra="Tapez une valeur puis Entrée (ou une virgule).">
                        <Select mode="tags" tokenSeparators={[',']} open={false} placeholder="Rouge, Bleu, Vert" data-testid="attribut-valeurs" />
                    </Form.Item>
                    <Form.Item name="ordre" label="Ordre"><InputNumber min={0} max={9999} /></Form.Item>
                </Form>
            </Modal>
        </div>
    );
}
