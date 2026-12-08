'use client';
/**
 * CMS · Pages de la vitrine. Pages système (panier, commande, favoris, comparateur, suivi de commande, à propos,
 * contact, FAQ, 404, devenir vendeur, boutique d'un vendeur) : adresse figée, toujours en ligne, jamais supprimées ;
 * les pages fonctionnelles n'ont que titre et référencement. Pages libres : servies à la racine, « /{adresse} »,
 * adresse choisie librement (une ancienne adresse redirige). Bloc « Référencement SEO / GEO » avec baguettes IA.
 * API : /admin/marketplace/cms/pages[/{pid}[/statut|/versions/{vid}/restaurer]].
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Button, Col, Form, Input, Popconfirm, Row, Segmented, Spin, Table } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, Fiche, date, useApi } from '../commun';
import { adressePage } from '~/zayado/cms/adresses';
import { BlocSeoGeo, EditeurContenu, SEO_VIDE, Versions, agir } from './outils';

const BASE = '/admin/marketplace/cms/pages';

export function ListePages() {
    const router = useRouter();
    const { donnees, erreur } = useApi(BASE);
    const [filtre, setFiltre] = useState('toutes');
    const items = useMemo(
        () => (donnees?.items || []).filter((p) => filtre === 'toutes' || (filtre === 'systeme' ? p.systeme : !p.systeme)),
        [donnees, filtre],
    );
    return (
        <div data-testid="admin-cms-pages">
            <EnTete titre="Pages" description="Pages de la vitrine : pages système et pages libres">
                <Button type="primary" onClick={() => router.push('/espace-admin/cms/pages/nouvelle')} data-testid="page-nouvelle">
                    <i className="icon-plus" /> Nouvelle page
                </Button>
            </EnTete>
            <Carte>
                <div className="ps-section__header">
                    <Segmented value={filtre} onChange={setFiltre} data-testid="filtre-pages"
                        options={[{ value: 'toutes', label: 'Toutes' }, { value: 'systeme', label: 'Pages système' }, { value: 'libres', label: 'Pages libres' }]} />
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="id" dataSource={items} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 760 }} locale={{ emptyText: 'Aucune page.' }}
                        columns={[
                            {
                                title: 'Titre', dataIndex: 'titre', render: (t, p) => (
                                    <Link href={`/espace-admin/cms/pages/${p.id}`} data-testid="page-lien">
                                        {p.systeme ? <i className="icon-lock" title="Page système" style={{ marginRight: 6 }} /> : null}
                                        <strong>{t}</strong>
                                    </Link>
                                ),
                            },
                            { title: 'Adresse', render: (_, p) => <a href={adressePage(p)} target="_blank" rel="noreferrer">{adressePage(p)}</a> },
                            { title: 'Type', render: (_, p) => (p.systeme ? (p.editable ? 'Système · contenu' : 'Système · fonctionnelle') : 'Libre') },
                            { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                            { title: 'Modifiée le', dataIndex: 'maj_le', render: (d) => date(d, true) },
                            {
                                // Seul ajout du Page Builder à la rubrique Pages : il ouvre l'éditeur visuel sur la même page
                                // (même identifiant), sans rien changer aux données gérées ici.
                                title: 'Actions', key: 'actions', fixed: 'right', render: (_, p) => (
                                    <Link href={`/page-builder?cle=${encodeURIComponent(`page:${p.id}`)}`} className="ps-btn ps-btn--sm zy-btn-builder" data-testid={`page-builder-${p.slug}`}>
                                        <i className="icon-pencil-ruler" /> Éditer avec Page Builder
                                    </Link>
                                ),
                            },
                        ]} />
                ) : null}
            </Carte>
        </div>
    );
}

const VIDE = { titre: '', slug: '', contenu: '', ...SEO_VIDE };

export function EditeurPage({ pid }) {
    const nouvelle = pid === 'nouvelle';
    const router = useRouter();
    const { donnees: p, erreur, setDonnees } = useApi(nouvelle ? null : `${BASE}/${pid}`);
    const [form] = Form.useForm();
    const [envoi, setEnvoi] = useState('');
    const [modifie, setModifie] = useState(false);

    useEffect(() => {
        form.setFieldsValue({ ...VIDE, ...(p || {}) });
        setModifie(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [p]);

    if (!nouvelle && p === null) return <Spin />;
    if (!nouvelle && p === false) return <p className="zy-admin-vide" data-testid="fiche-erreur">{erreur}</p>;

    const recharger = async () => setDonnees(await call(`${BASE}/${pid}`));
    const enregistrer = async (v) => {
        setEnvoi('enregistrer');
        const corps = p && !p.editable ? { ...v, contenu: '' } : v;
        const r = await agir(nouvelle ? call(BASE, 'POST', corps) : call(`${BASE}/${pid}`, 'PUT', corps), 'Page enregistrée.');
        setEnvoi('');
        if (r && nouvelle) router.replace(`/espace-admin/cms/pages/${r.id}`);
        else if (r) await recharger();
    };
    const statut = async (s, libelle) => {
        setEnvoi(s);
        const r = await agir(call(`${BASE}/${pid}/statut`, 'POST', { statut: s }), libelle);
        setEnvoi('');
        if (r) await recharger();
    };
    const supprimer = async () => {
        if (await agir(call(`${BASE}/${pid}`, 'DELETE'), 'Page supprimée.')) router.replace('/espace-admin/cms/pages');
    };

    return (
        <div data-testid="admin-editeur-page">
            <EnTete titre={nouvelle ? 'Nouvelle page' : p.titre} description={nouvelle ? 'Brouillon : elle ne sera visible qu’une fois publiée' : `Modifiée le ${date(p.maj_le, true)}`}
                retour={{ href: '/espace-admin/cms/pages', libelle: 'Pages' }}>
                {!nouvelle ? <Badge statut={p.statut} /> : null}
                {!nouvelle && p.statut === 'publie' ? <Button href={adressePage(p)} target="_blank" data-testid="page-voir">Voir sur le site</Button> : null}
                {!nouvelle && !p.systeme && p.statut !== 'publie' ? (
                    <Button type="primary" onClick={() => statut('publie', 'Page publiée.')} loading={envoi === 'publie'} disabled={modifie} data-testid="page-publier">Publier</Button>
                ) : null}
                {!nouvelle && !p.systeme && p.statut === 'publie' ? (
                    <Button onClick={() => statut('brouillon', 'Page retirée du site.')} loading={envoi === 'brouillon'} data-testid="page-depublier">Dépublier</Button>
                ) : null}
                {!nouvelle && !p.systeme && p.statut !== 'publie' ? (
                    <Popconfirm title="Supprimer définitivement cette page et ses versions ?" okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={supprimer}>
                        <Button danger data-testid="page-supprimer">Supprimer</Button>
                    </Popconfirm>
                ) : null}
            </EnTete>
            {p?.systeme ? (
                <Alert type="info" showIcon style={{ marginBottom: 24 }} data-testid="page-systeme"
                    message={p.editable ? 'Page système : son adresse est figée et elle reste toujours en ligne.' : 'Page système fonctionnelle : son contenu est produit par la Marketplace ; seuls le titre et le référencement se modifient.'} />
            ) : null}
            <Form form={form} layout="vertical" onFinish={enregistrer} onValuesChange={() => setModifie(true)} data-testid="form-page">
                <Row gutter={[24, 0]}>
                    <Col xs={24} xl={16}>
                        <Carte titre="Contenu">
                            <Form.Item name="titre" label="Titre" rules={[{ required: true, min: 2, max: 255 }]}><Input data-testid="page-titre" /></Form.Item>
                            {!p || p.editable ? (
                                <Form.Item name="contenu" label="Texte de la page"><EditeurContenu testid="page-contenu" /></Form.Item>
                            ) : null}
                        </Carte>
                        <Carte titre="Adresse">
                            <Form.Item name="slug" label="Adresse de la page" extra={p?.systeme ? 'Adresse figée.' : 'Adresse à la racine du site, libre : /mon-adresse ou /rubrique/mon-adresse. Vide : déduite du titre. Si vous la changez, l’ancienne redirige vers la nouvelle.'}>
                                <Input addonBefore="/" maxLength={180} disabled={!!p?.systeme} placeholder="ex. conditions-aide-au-financement" data-testid="page-slug" />
                            </Form.Item>
                        </Carte>
                        <Carte titre="Référencement SEO / GEO" testid="carte-seo">
                            <BlocSeoGeo form={form} type="page" surChangement={() => setModifie(true)} />
                        </Carte>
                    </Col>
                    <Col xs={24} xl={8}>
                        <Carte titre="Publication">
                            {!nouvelle ? <Fiche lignes={[['Statut', <Badge key="s" statut={p.statut} />], ['Publiée le', date(p.publie_le, true)], ['Adresse', adressePage(p)]]} /> : null}
                            <Button type="primary" htmlType="submit" block loading={envoi === 'enregistrer'} data-testid="page-enregistrer">
                                {nouvelle ? 'Créer le brouillon' : 'Enregistrer'}
                            </Button>
                        </Carte>
                        {!nouvelle ? (
                            <Carte titre="Versions" testid="carte-versions">
                                <Versions items={p.versions} chemin={`${BASE}/${pid}`} surRestauration={(r) => setDonnees(r)} />
                            </Carte>
                        ) : null}
                    </Col>
                </Row>
            </Form>
        </div>
    );
}
