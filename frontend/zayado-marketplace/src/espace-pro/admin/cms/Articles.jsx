'use client';
/**
 * CMS · Blog : liste des articles et catégories d'articles (onglets), éditeur d'article avec aperçu, statut
 * (brouillon / publié / archivé), adresse libre à la racine du site (« /{adresse} »), bloc « Référencement SEO / GEO »
 * avec baguettes IA et historique des versions avec restauration.
 * API : /admin/marketplace/cms/articles[/{aid}[/statut|/versions/{vid}/restaurer]] et /cms/categories-articles.
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Segmented, Select, Spin, Table, Tabs } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, Fiche, date, useApi } from '../commun';
import { BlocSeoGeo, ChampImage, EditeurContenu, SEO_VIDE, Versions, agir } from './outils';
import { adresseArticle } from '~/zayado/cms/adresses';

const BASE = '/admin/marketplace/cms';

function TableArticles() {
    const [statut, setStatut] = useState('');
    const [q, setQ] = useState('');
    const [recherche, setRecherche] = useState('');
    const [page, setPage] = useState(1);
    const params = new URLSearchParams({ q: recherche, statut, page: String(page) });
    const { donnees, erreur } = useApi(`${BASE}/articles?${params}`);
    const { donnees: cats } = useApi(`${BASE}/categories-articles`);
    const noms = useMemo(() => Object.fromEntries((cats?.items || []).map((c) => [c.id, c.nom])), [cats]);
    return (
        <>
            <div className="ps-section__header">
                <Segmented value={statut} onChange={(v) => { setStatut(v); setPage(1); }} data-testid="filtre-articles"
                    options={[{ value: '', label: 'Tous' }, { value: 'publie', label: 'Publiés' }, { value: 'brouillon', label: 'Brouillons' }, { value: 'archive', label: 'Archivés' }]} />
                <Input.Search value={q} onChange={(e) => setQ(e.target.value)} onSearch={(v) => { setRecherche(v.trim()); setPage(1); }} placeholder="Titre ou mot-clé" allowClear style={{ maxWidth: 320 }} />
            </div>
            {donnees === null ? <Spin /> : null}
            {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
            {donnees ? (
                <Table rowKey="id" dataSource={donnees.items} scroll={{ x: 800 }} locale={{ emptyText: 'Aucun article.' }}
                    pagination={{ current: page, pageSize: donnees.par_page, total: donnees.total, onChange: setPage, hideOnSinglePage: true }}
                    columns={[
                        { title: 'Titre', dataIndex: 'titre', render: (t, a) => <Link href={`/espace-admin/cms/articles/${a.id}`} data-testid="article-lien"><strong>{t}</strong></Link> },
                        { title: 'Catégories', dataIndex: 'categorie_ids', render: (ids) => ids.map((i) => noms[i]).filter(Boolean).join(', ') || '—' },
                        { title: 'Auteur', dataIndex: 'auteur', render: (a) => a || '—' },
                        { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                        { title: 'Publié le', dataIndex: 'publie_le', render: (d) => date(d) },
                        { title: 'Modifié le', dataIndex: 'maj_le', render: (d) => date(d, true) },
                    ]} />
            ) : null}
        </>
    );
}

function CategoriesArticles() {
    const { donnees, erreur, recharger } = useApi(`${BASE}/categories-articles`);
    const [edition, setEdition] = useState(null);
    const [form] = Form.useForm();
    const ouvrir = (c) => {
        form.resetFields();
        form.setFieldsValue(c || { ordre: 0 });
        setEdition(c || {});
    };
    const enregistrer = async (v) => {
        const r = await agir(
            edition.id ? call(`${BASE}/categories-articles/${edition.id}`, 'PUT', v) : call(`${BASE}/categories-articles`, 'POST', v),
            'Catégorie enregistrée.',
        );
        if (r) {
            setEdition(null);
            recharger();
        }
    };
    const supprimer = async (c) => {
        if (await agir(call(`${BASE}/categories-articles/${c.id}`, 'DELETE'), 'Catégorie supprimée.')) recharger();
    };
    return (
        <div data-testid="categories-articles">
            <div className="ps-section__header">
                <span>Les catégories classent les articles du blog ; supprimer une catégorie la retire des articles.</span>
                <Button onClick={() => ouvrir(null)} data-testid="categorie-article-nouvelle"><i className="icon-plus" /> Nouvelle catégorie</Button>
            </div>
            {donnees === null ? <Spin /> : null}
            {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
            {donnees ? (
                <Table rowKey="id" dataSource={donnees.items} pagination={false} locale={{ emptyText: 'Aucune catégorie.' }}
                    columns={[
                        { title: 'Nom', dataIndex: 'nom', render: (n) => <strong>{n}</strong> },
                        { title: 'Adresse', dataIndex: 'slug', render: (s) => <a href={`/blog?categorie=${s}`} target="_blank" rel="noreferrer">/blog?categorie={s}</a> },
                        { title: 'Articles', dataIndex: 'nombre', align: 'right' },
                        { title: 'Ordre', dataIndex: 'ordre', align: 'right' },
                        {
                            title: '', align: 'right', render: (_, c) => (
                                <span style={{ whiteSpace: 'nowrap' }}>
                                    <Button size="small" onClick={() => ouvrir(c)}>Modifier</Button>{' '}
                                    <Popconfirm title={`Supprimer « ${c.nom} » ?`} okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimer(c)}>
                                        <Button size="small" danger data-testid="categorie-article-supprimer">Supprimer</Button>
                                    </Popconfirm>
                                </span>
                            ),
                        },
                    ]} />
            ) : null}
            <Modal open={!!edition} title={edition?.id ? 'Modifier la catégorie' : 'Nouvelle catégorie'} onCancel={() => setEdition(null)}
                okText="Enregistrer" cancelText="Annuler" onOk={() => form.submit()} okButtonProps={{ 'data-testid': 'categorie-article-enregistrer' }} forceRender>
                <Form form={form} layout="vertical" onFinish={enregistrer}>
                    <Form.Item name="nom" label="Nom" rules={[{ required: true, min: 2, max: 120 }]}><Input data-testid="categorie-article-nom" /></Form.Item>
                    <Form.Item name="resume" label="Présentation"><Input.TextArea rows={2} maxLength={500} /></Form.Item>
                    <Form.Item name="image" label="Image"><ChampImage /></Form.Item>
                    <Form.Item name="ordre" label="Ordre"><InputNumber min={0} max={9999} /></Form.Item>
                </Form>
            </Modal>
        </div>
    );
}

export function ListeArticles() {
    const onglet = useSearchParams().get('onglet') === 'categories' ? 'categories' : 'articles';
    const router = useRouter();
    return (
        <div data-testid="admin-cms-articles">
            <EnTete titre="Blog" description="Articles et catégories du blog de la vitrine">
                <Button type="primary" onClick={() => router.push('/espace-admin/cms/articles/nouveau')} data-testid="article-nouveau">
                    <i className="icon-plus" /> Nouvel article
                </Button>
            </EnTete>
            <Carte>
                <Tabs activeKey={onglet} onChange={(k) => router.replace(k === 'articles' ? '/espace-admin/cms/articles' : '/espace-admin/cms/articles?onglet=categories')}
                    items={[
                        { key: 'articles', label: 'Articles', children: <TableArticles /> },
                        { key: 'categories', label: 'Catégories', children: <CategoriesArticles /> },
                    ]} />
            </Carte>
        </div>
    );
}

const VIDE = { titre: '', slug: '', resume: '', contenu: '', image: '', auteur: '', tags: '', categorie_ids: [], ...SEO_VIDE };

export function EditeurArticle({ aid }) {
    const nouveau = aid === 'nouveau';
    const router = useRouter();
    const { donnees: a, erreur, setDonnees } = useApi(nouveau ? null : `${BASE}/articles/${aid}`);
    const { donnees: cats } = useApi(`${BASE}/categories-articles`);
    const [form] = Form.useForm();
    const [envoi, setEnvoi] = useState('');
    const [modifie, setModifie] = useState(false);
    const remplir = (d) => {
        form.setFieldsValue({ ...VIDE, ...d, tags: (d.tags || []).join(', ') });
        setModifie(false);
    };

    useEffect(() => {
        if (a) remplir(a);
        else if (nouveau) form.setFieldsValue(VIDE);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [a, nouveau]);

    if (!nouveau && a === null) return <Spin />;
    if (!nouveau && a === false) return <p className="zy-admin-vide" data-testid="fiche-erreur">{erreur}</p>;

    const recharger = async () => setDonnees(await call(`${BASE}/articles/${aid}`));
    const enregistrer = async (v) => {
        setEnvoi('enregistrer');
        const r = await agir(nouveau ? call(`${BASE}/articles`, 'POST', v) : call(`${BASE}/articles/${aid}`, 'PUT', v), 'Article enregistré.');
        setEnvoi('');
        if (r && nouveau) router.replace(`/espace-admin/cms/articles/${r.id}`);
        else if (r) await recharger();
    };
    const statut = async (s, libelle) => {
        setEnvoi(s);
        const r = await agir(call(`${BASE}/articles/${aid}/statut`, 'POST', { statut: s }), libelle);
        setEnvoi('');
        if (r) await recharger();
    };
    const supprimer = async () => {
        if (await agir(call(`${BASE}/articles/${aid}`, 'DELETE'), 'Article supprimé.')) router.replace('/espace-admin/cms/articles');
    };

    return (
        <div data-testid="admin-editeur-article">
            <EnTete titre={nouveau ? 'Nouvel article' : a.titre} description={nouveau ? 'Brouillon : il ne sera visible qu’une fois publié' : `Modifié le ${date(a.maj_le, true)}`}
                retour={{ href: '/espace-admin/cms/articles', libelle: 'Blog' }}>
                {!nouveau ? <Badge statut={a.statut} /> : null}
                {!nouveau && a.statut !== 'publie' ? (
                    <Button type="primary" onClick={() => statut('publie', 'Article publié.')} loading={envoi === 'publie'} disabled={modifie} title={modifie ? 'Enregistrez d’abord vos modifications' : ''} data-testid="article-publier">Publier</Button>
                ) : null}
                {!nouveau && a.statut === 'publie' ? (
                    <>
                        <Button href={adresseArticle(a)} target="_blank" data-testid="article-voir">Voir sur le site</Button>
                        <Button onClick={() => statut('brouillon', 'Article retiré du blog.')} loading={envoi === 'brouillon'} data-testid="article-depublier">Dépublier</Button>
                    </>
                ) : null}
                {!nouveau && a.statut !== 'archive' ? <Button onClick={() => statut('archive', 'Article archivé.')} loading={envoi === 'archive'} data-testid="article-archiver">Archiver</Button> : null}
                {!nouveau && a.statut !== 'publie' ? (
                    <Popconfirm title="Supprimer définitivement cet article et ses versions ?" okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={supprimer}>
                        <Button danger data-testid="article-supprimer">Supprimer</Button>
                    </Popconfirm>
                ) : null}
            </EnTete>
            <Form form={form} layout="vertical" onFinish={enregistrer} onValuesChange={() => setModifie(true)} data-testid="form-article">
                <Row gutter={[24, 0]}>
                    <Col xs={24} xl={16}>
                        <Carte titre="Contenu">
                            <Form.Item name="titre" label="Titre" rules={[{ required: true, min: 3, max: 255 }]}><Input data-testid="article-titre" /></Form.Item>
                            <Form.Item name="resume" label="Résumé" extra="Affiché dans la liste des articles."><Input.TextArea rows={2} maxLength={2000} data-testid="article-resume" /></Form.Item>
                            <Form.Item name="contenu" label="Texte de l'article"><EditeurContenu testid="article-contenu" /></Form.Item>
                        </Carte>
                        <Carte titre="Adresse">
                            <Form.Item name="slug" label="Adresse de l'article"
                                extra="Adresse à la racine du site, libre : /mon-article ou /rubrique/mon-article. Vide : déduite du titre. Si vous la changez, l’ancienne redirige vers la nouvelle.">
                                <Input addonBefore="/" maxLength={180} placeholder="ex. financer-sa-creation" data-testid="article-slug" />
                            </Form.Item>
                        </Carte>
                        <Carte titre="Référencement SEO / GEO" testid="carte-seo">
                            <BlocSeoGeo form={form} type="article" surChangement={() => setModifie(true)} />
                        </Carte>
                    </Col>
                    <Col xs={24} xl={8}>
                        <Carte titre="Publication">
                            {!nouveau ? <Fiche lignes={[['Statut', <Badge key="s" statut={a.statut} />], ['Publié le', date(a.publie_le, true)], ['Adresse', adresseArticle(a)]]} /> : null}
                            <Button type="primary" htmlType="submit" block loading={envoi === 'enregistrer'} data-testid="article-enregistrer">
                                {nouveau ? 'Créer le brouillon' : 'Enregistrer'}
                            </Button>
                        </Carte>
                        <Carte titre="Classement">
                            <Form.Item name="categorie_ids" label="Catégories">
                                <Select mode="multiple" allowClear options={(cats?.items || []).map((c) => ({ value: c.id, label: c.nom }))} placeholder="Aucune" data-testid="article-categories" />
                            </Form.Item>
                            <Form.Item name="tags" label="Étiquettes du blog" extra="Séparées par des virgules (filtres du blog)."><Input maxLength={255} /></Form.Item>
                            <Form.Item name="auteur" label="Signature"><Input maxLength={120} placeholder="L'équipe Zayado" /></Form.Item>
                        </Carte>
                        <Carte titre="Image à la une">
                            <Form.Item name="image" noStyle><ChampImage testid="article-image" /></Form.Item>
                        </Carte>
                        {!nouveau ? (
                            <Carte titre="Versions" testid="carte-versions">
                                <Versions items={a.versions} chemin={`${BASE}/articles/${aid}`} surRestauration={(r) => setDonnees(r)} />
                            </Carte>
                        ) : null}
                    </Col>
                </Row>
            </Form>
        </div>
    );
}
