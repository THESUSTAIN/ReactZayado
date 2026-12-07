'use client';
/**
 * CMS · Catalogue : fiches produits et services des vendeurs (onglet Fiches) et catégories de l'offre (onglet Catégories).
 * La fiche se corrige ici (contenu, prix, stock, catégorie, images, attributs, mise en avant, prix barré) et porte ses
 * variantes. Publication et refus passent par la modération existante (POST /vendeur/moderation/{pid}/publier|refuser).
 * API : /admin/marketplace/cms/catalogue[/{pid}[/variantes[/{vid}]]] et /admin/marketplace/categories.
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AutoComplete, Button, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Segmented, Select, Spin, Switch, Table, Tabs, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, Fiche, date, demanderMotif, euros, useApi } from '../commun';
import { ChampImage, agir } from './outils';

const BASE = '/admin/marketplace/cms/catalogue';
const statutFiche = (s) => (s === 'en_attente' ? 'en_attente_verif' : s);

function TableFiches() {
    const [type, setType] = useState('');
    const [statut, setStatut] = useState('');
    const [q, setQ] = useState('');
    const [recherche, setRecherche] = useState('');
    const [page, setPage] = useState(1);
    const params = new URLSearchParams({ q: recherche, type, statut, page: String(page) });
    const { donnees, erreur } = useApi(`${BASE}?${params}`);
    return (
        <>
            <div className="ps-section__header">
                <Segmented value={type} onChange={(v) => { setType(v); setPage(1); }} data-testid="filtre-type"
                    options={[{ value: '', label: 'Tout' }, { value: 'produit', label: 'Produits' }, { value: 'service', label: 'Services' }]} />
                <Select value={statut} onChange={(v) => { setStatut(v); setPage(1); }} style={{ minWidth: 180 }} data-testid="filtre-statut-fiche"
                    options={[{ value: '', label: 'Tous les statuts' }, { value: 'en_attente', label: 'En vérification' }, { value: 'publie', label: 'Publiées' },
                        { value: 'refuse', label: 'Refusées' }, { value: 'brouillon', label: 'Brouillons' }, { value: 'pause', label: 'En pause' }]} />
                <Input.Search value={q} onChange={(e) => setQ(e.target.value)} onSearch={(v) => { setRecherche(v.trim()); setPage(1); }}
                    placeholder="Titre, référence ou e-mail du vendeur" allowClear style={{ maxWidth: 340 }} />
            </div>
            {donnees === null ? <Spin /> : null}
            {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
            {donnees ? (
                <Table rowKey="id" dataSource={donnees.items} scroll={{ x: 960 }} locale={{ emptyText: 'Aucune fiche.' }}
                    pagination={{ current: page, pageSize: donnees.par_page, total: donnees.total, onChange: setPage, hideOnSinglePage: true }}
                    columns={[
                        { title: '', dataIndex: 'images', width: 64, render: (i) => (i?.[0] ? <img src={i[0]} alt="" className="zy-cms-vignette zy-cms-vignette--carree" /> : null) },
                        {
                            title: 'Fiche', dataIndex: 'titre', render: (t, p) => (
                                <Link href={`/espace-admin/cms/catalogue/${p.id}`} data-testid="fiche-lien">
                                    <strong>{t}</strong>{p.mis_en_avant ? <i className="icon-star" title="Mise en avant" style={{ marginLeft: 6, color: '#fcb800' }} /> : null}
                                </Link>
                            ),
                        },
                        { title: 'Type', dataIndex: 'type', render: (t) => (t === 'service' ? 'Service' : 'Produit') },
                        { title: 'Vendeur', dataIndex: 'vendeur_email', render: (e, p) => <Link href={`/espace-admin/utilisateurs/${p.vendeur_id}`}>{e}</Link> },
                        { title: 'Catégorie', dataIndex: 'categorie', render: (c) => c || '—' },
                        { title: 'Prix', dataIndex: 'prix', align: 'right', render: (x, p) => (<>{p.prix_barre ? <del style={{ color: '#999', marginRight: 6 }}>{euros(p.prix_barre)}</del> : null}{euros(x)}</>) },
                        { title: 'Variantes', dataIndex: 'variantes', align: 'right', render: (n) => n || '—' },
                        { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={statutFiche(s)} /> },
                        { title: 'Modifiée le', dataIndex: 'maj_le', render: (d) => date(d) },
                    ]} />
            ) : null}
        </>
    );
}

const TYPES_CATEGORIE = [
    { value: 'tous', label: 'Produits et services' },
    { value: 'produit', label: 'Produits' },
    { value: 'service', label: 'Services' },
];

function CategoriesProduits() {
    const { donnees, erreur, recharger } = useApi('/admin/marketplace/categories');
    const [edition, setEdition] = useState(null);
    const [form] = Form.useForm();
    const items = donnees?.items || [];
    const noms = Object.fromEntries(items.map((c) => [c.id, c.nom]));
    const ouvrir = (c) => {
        form.resetFields();
        form.setFieldsValue(c ? { ...c, parent_id: c.parent_id || undefined } : { type: 'tous', ordre: 0, actif: true });
        setEdition(c || {});
    };
    const enregistrer = async (v) => {
        const corps = { ...v, parent_id: v.parent_id || null, description: v.description || '', ordre: v.ordre || 0 };
        const r = await agir(
            edition.id ? call(`/admin/marketplace/categories/${edition.id}`, 'PUT', corps) : call('/admin/marketplace/categories', 'POST', corps),
            'Catégorie enregistrée.',
        );
        if (r) {
            setEdition(null);
            recharger();
        }
    };
    const supprimer = async (c) => {
        const r = await agir(call(`/admin/marketplace/categories/${c.id}`, 'DELETE'));
        if (r) {
            message.success(c.nombre ? 'Catégorie utilisée : elle est désactivée.' : 'Catégorie supprimée.');
            recharger();
        }
    };
    return (
        <div data-testid="categories-produits">
            <div className="ps-section__header">
                <span>Les catégories servent aux vendeurs pour classer leurs fiches et à la vitrine pour ses rayons.</span>
                <Button onClick={() => ouvrir(null)} data-testid="categorie-produit-nouvelle"><i className="icon-plus" /> Nouvelle catégorie</Button>
            </div>
            {donnees === null ? <Spin /> : null}
            {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
            {donnees ? (
                <Table rowKey="id" dataSource={items} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 700 }} locale={{ emptyText: 'Aucune catégorie.' }}
                    columns={[
                        { title: 'Nom', dataIndex: 'nom', render: (n, c) => (<>{c.parent_id ? <span style={{ color: '#999' }}>{noms[c.parent_id]} › </span> : null}<strong>{n}</strong></>) },
                        { title: 'Pour', dataIndex: 'type', render: (t) => TYPES_CATEGORIE.find((x) => x.value === t)?.label || t },
                        { title: 'Fiches', dataIndex: 'nombre', align: 'right' },
                        { title: 'Ordre', dataIndex: 'ordre', align: 'right' },
                        { title: 'Statut', dataIndex: 'actif', render: (a) => <Badge statut={a ? 'active' : 'suspendue'} libelle={a ? 'Active' : 'Désactivée'} /> },
                        {
                            title: '', align: 'right', render: (_, c) => (
                                <span style={{ whiteSpace: 'nowrap' }}>
                                    <Button size="small" onClick={() => ouvrir(c)}>Modifier</Button>{' '}
                                    <Popconfirm title={c.nombre ? `« ${c.nom} » est utilisée : la désactiver ?` : `Supprimer « ${c.nom} » ?`} okText="Confirmer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimer(c)}>
                                        <Button size="small" danger disabled={!c.actif}>{c.nombre ? 'Désactiver' : 'Supprimer'}</Button>
                                    </Popconfirm>
                                </span>
                            ),
                        },
                    ]} />
            ) : null}
            <Modal open={!!edition} title={edition?.id ? 'Modifier la catégorie' : 'Nouvelle catégorie'} onCancel={() => setEdition(null)}
                okText="Enregistrer" cancelText="Annuler" onOk={() => form.submit()} okButtonProps={{ 'data-testid': 'categorie-produit-enregistrer' }} forceRender>
                <Form form={form} layout="vertical" onFinish={enregistrer}>
                    <Form.Item name="nom" label="Nom" rules={[{ required: true, min: 2, max: 120 }]}><Input data-testid="categorie-produit-nom" /></Form.Item>
                    <Row gutter={16}>
                        <Col span={12}><Form.Item name="type" label="Pour"><Select options={TYPES_CATEGORIE} /></Form.Item></Col>
                        <Col span={12}>
                            <Form.Item name="parent_id" label="Catégorie parente">
                                <Select allowClear placeholder="Aucune" options={items.filter((c) => !c.parent_id && c.id !== edition?.id).map((c) => ({ value: c.id, label: c.nom }))} />
                            </Form.Item>
                        </Col>
                    </Row>
                    <Form.Item name="description" label="Description"><Input.TextArea rows={2} maxLength={2000} /></Form.Item>
                    <Row gutter={16}>
                        <Col span={12}><Form.Item name="ordre" label="Ordre"><InputNumber min={0} max={9999} /></Form.Item></Col>
                        <Col span={12}><Form.Item name="actif" label="Active" valuePropName="checked"><Switch /></Form.Item></Col>
                    </Row>
                </Form>
            </Modal>
        </div>
    );
}

export function ListeCatalogue() {
    const onglet = useSearchParams().get('onglet') === 'categories' ? 'categories' : 'fiches';
    const router = useRouter();
    return (
        <div data-testid="admin-cms-catalogue">
            <EnTete titre="Catalogue" description="Fiches produits et services des vendeurs, catégories de l'offre" />
            <Carte>
                <Tabs activeKey={onglet} onChange={(k) => router.replace(k === 'fiches' ? '/espace-admin/cms/catalogue' : '/espace-admin/cms/catalogue?onglet=categories')}
                    items={[
                        { key: 'fiches', label: 'Fiches', children: <TableFiches /> },
                        { key: 'categories', label: 'Catégories', children: <CategoriesProduits /> },
                    ]} />
            </Carte>
        </div>
    );
}

/** Combinaisons des valeurs des attributs « variation » (produit cartésien), 100 au plus. */
function combinaisons(attributs) {
    const axes = (attributs || []).filter((a) => a?.variation && a.nom && a.valeurs?.length);
    if (!axes.length) return [];
    let out = [{}];
    for (const a of axes) {
        out = out.flatMap((c) => a.valeurs.map((v) => ({ ...c, [a.nom]: v })));
        if (out.length > 100) return out.slice(0, 100);
    }
    return out;
}

function FenetreVariante({ edition, fiche, fermer, enregistree }) {
    const [form] = Form.useForm();
    const [envoi, setEnvoi] = useState(false);
    const axes = (fiche.attributs || []).filter((a) => a.variation);
    useEffect(() => {
        if (!edition) return;
        form.resetFields();
        form.setFieldsValue({ actif: true, ordre: 0, ...edition, attributs: { ...(edition.attributs || {}) } });
    }, [edition, form]);
    const enregistrer = async (v) => {
        setEnvoi(true);
        const corps = { ...v, attributs: Object.fromEntries(Object.entries(v.attributs || {}).filter(([, x]) => x)), prix: v.prix ? String(v.prix) : null, prix_barre: v.prix_barre ? String(v.prix_barre) : null };
        const chemin = `${BASE}/${fiche.id}/variantes${edition.id ? `/${edition.id}` : ''}`;
        const r = await agir(call(chemin, edition.id ? 'PUT' : 'POST', corps), 'Variante enregistrée.');
        setEnvoi(false);
        if (r) enregistree(r);
    };
    return (
        <Modal open={!!edition} title={edition?.id ? 'Modifier la variante' : 'Nouvelle variante'} width={680} onCancel={fermer} okText="Enregistrer" cancelText="Annuler"
            confirmLoading={envoi} onOk={() => form.submit()} okButtonProps={{ 'data-testid': 'variante-enregistrer' }} forceRender>
            <Form form={form} layout="vertical" onFinish={enregistrer} data-testid="form-variante">
                {axes.length ? (
                    <Row gutter={16}>
                        {axes.map((a) => (
                            <Col xs={24} md={12} key={a.nom}>
                                <Form.Item name={['attributs', a.nom]} label={a.nom}>
                                    <Select allowClear options={a.valeurs.map((x) => ({ value: x, label: x }))} data-testid={`variante-attribut-${a.nom}`} />
                                </Form.Item>
                            </Col>
                        ))}
                    </Row>
                ) : (
                    <p className="zy-cms-aide">Cochez « Sert aux variantes » sur un attribut de la fiche pour choisir ses valeurs ici.</p>
                )}
                <Form.Item name="nom" label="Nom" extra="Laissez vide pour reprendre les valeurs (ex. « Rouge / M »)."><Input maxLength={160} data-testid="variante-nom" /></Form.Item>
                <Row gutter={16}>
                    <Col xs={12} md={8}><Form.Item name="prix" label="Prix (vide = prix de la fiche)"><InputNumber min={0} step={0.01} style={{ width: '100%' }} data-testid="variante-prix" /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item name="prix_barre" label="Prix barré"><InputNumber min={0} step={0.01} style={{ width: '100%' }} /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item name="stock" label="Stock"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item name="sku" label="Référence"><Input maxLength={80} /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item name="ordre" label="Ordre"><InputNumber min={0} max={9999} style={{ width: '100%' }} /></Form.Item></Col>
                    <Col xs={12} md={8}><Form.Item name="actif" label="Proposée" valuePropName="checked"><Switch /></Form.Item></Col>
                </Row>
                <Form.Item name="image" label="Image"><ChampImage /></Form.Item>
            </Form>
        </Modal>
    );
}

export function FicheCatalogue({ pid }) {
    const { donnees: f, erreur, setDonnees } = useApi(`${BASE}/${pid}`);
    const [form] = Form.useForm();
    const [envoi, setEnvoi] = useState('');
    const [variante, setVariante] = useState(null);
    const [modifie, setModifie] = useState(false);
    const attributsSaisis = Form.useWatch('attributs', form);

    useEffect(() => {
        if (!f) return;
        form.setFieldsValue({
            titre: f.titre, description: f.description, prix: Number(f.prix) || 0, prix_barre: f.prix_barre ? Number(f.prix_barre) : null,
            stock: f.stock, sku: f.sku, categorie_id: f.categorie_id || undefined, images: f.images?.length ? f.images : [], mis_en_avant: f.mis_en_avant,
            attributs: f.attributs || [],
        });
        setModifie(false);
    }, [f, form]);

    const valeursConnues = useMemo(() => Object.fromEntries((f?.attributs_disponibles || []).map((a) => [a.nom, a.valeurs])), [f]);
    if (f === null) return <Spin />;
    if (f === false) return <p className="zy-admin-vide" data-testid="fiche-erreur">{erreur}</p>;

    const enregistrer = async (v) => {
        setEnvoi('enregistrer');
        const corps = {
            ...v, prix: String(v.prix ?? ''), prix_barre: v.prix_barre ? String(v.prix_barre) : null, sku: v.sku || '', description: v.description || '',
            categorie_id: v.categorie_id || null, images: (v.images || []).filter(Boolean),
            attributs: (v.attributs || []).filter((a) => a?.nom).map((a) => ({ nom: a.nom, valeurs: a.valeurs || [], visible: a.visible !== false, variation: !!a.variation })),
        };
        const r = await agir(call(`${BASE}/${pid}`, 'PUT', corps), 'Fiche mise à jour.');
        setEnvoi('');
        if (r) setDonnees(r);
    };
    const publier = async () => {
        setEnvoi('publier');
        const r = await agir(call(`/vendeur/moderation/${pid}/publier`, 'POST'), 'Fiche publiée sur la Marketplace.');
        setEnvoi('');
        if (r) setDonnees(await call(`${BASE}/${pid}`));
    };
    const refuser = async () => {
        const motif = await demanderMotif({ titre: 'Refuser la fiche', texte: 'Le vendeur verra ce motif et pourra corriger sa fiche.', obligatoire: true, bouton: 'Refuser', danger: true });
        if (!motif) return;
        setEnvoi('refuser');
        const r = await agir(call(`/vendeur/moderation/${pid}/refuser`, 'POST', { motif }), 'Fiche refusée.');
        setEnvoi('');
        if (r) setDonnees(await call(`${BASE}/${pid}`));
    };
    const supprimerVariante = async (v) => {
        const r = await agir(call(`${BASE}/${pid}/variantes/${v.id}`, 'DELETE'), 'Variante supprimée.');
        if (r) setDonnees(r);
    };
    const manquantes = combinaisons(f.attributs).filter((c) => !f.variantes.some((v) => Object.keys(c).every((k) => v.attributs?.[k] === c[k])));
    const generer = async () => {
        setEnvoi('generer');
        let r = null;
        for (const c of manquantes.slice(0, 100 - f.variantes.length)) {
            r = (await agir(call(`${BASE}/${pid}/variantes`, 'POST', { attributs: c }))) || r;
        }
        setEnvoi('');
        if (r) {
            message.success('Variantes créées.');
            setDonnees(r);
        }
    };
    const categories = f.categories.filter((c) => c.type === 'tous' || c.type === (f.type === 'service' ? 'service' : 'produit'));

    return (
        <div data-testid="admin-fiche-catalogue">
            <EnTete titre={f.titre} description={`${f.type === 'service' ? 'Service' : 'Produit'} · ${f.vendeur_email} · modifiée le ${date(f.maj_le, true)}`}
                retour={{ href: '/espace-admin/cms/catalogue', libelle: 'Catalogue' }}>
                <Badge statut={statutFiche(f.statut)} />
                {f.statut === 'publie' ? <Button href={`/product/${f.id}`} target="_blank" data-testid="fiche-voir">Voir sur le site</Button> : null}
                {f.statut === 'en_attente' ? <Button type="primary" onClick={publier} loading={envoi === 'publier'} data-testid="fiche-publier">Publier</Button> : null}
                {f.statut !== 'refuse' ? <Button danger onClick={refuser} loading={envoi === 'refuser'} data-testid="fiche-refuser">Refuser</Button> : null}
            </EnTete>
            {f.statut === 'refuse' && f.motif_refus ? <p className="zy-cms-refus" data-testid="fiche-motif">Motif du refus : {f.motif_refus}</p> : null}
            <Form form={form} layout="vertical" onFinish={enregistrer} onValuesChange={() => setModifie(true)} data-testid="form-fiche">
                <Row gutter={[24, 0]}>
                    <Col xs={24} xl={16}>
                        <Carte titre="Fiche">
                            <Form.Item name="titre" label="Titre" rules={[{ required: true, min: 3, max: 255 }]}><Input data-testid="fiche-titre" /></Form.Item>
                            <Form.Item name="description" label="Description"><Input.TextArea rows={6} maxLength={20000} /></Form.Item>
                            <Row gutter={16}>
                                <Col xs={12} md={6}><Form.Item name="prix" label="Prix" rules={[{ required: true }]}><InputNumber min={0.01} step={0.01} style={{ width: '100%' }} data-testid="fiche-prix" /></Form.Item></Col>
                                <Col xs={12} md={6}><Form.Item name="prix_barre" label="Prix barré"><InputNumber min={0} step={0.01} style={{ width: '100%' }} data-testid="fiche-prix-barre" /></Form.Item></Col>
                                <Col xs={12} md={6}><Form.Item name="stock" label="Stock"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                                <Col xs={12} md={6}><Form.Item name="sku" label="Référence"><Input maxLength={80} /></Form.Item></Col>
                            </Row>
                            <Row gutter={16}>
                                <Col xs={24} md={16}>
                                    <Form.Item name="categorie_id" label="Catégorie">
                                        <Select allowClear placeholder="Aucune" options={categories.map((c) => ({ value: c.id, label: c.nom }))} />
                                    </Form.Item>
                                </Col>
                                <Col xs={24} md={8}>
                                    <Form.Item name="mis_en_avant" label="Mise en avant" valuePropName="checked"><Switch data-testid="fiche-mise-en-avant" /></Form.Item>
                                </Col>
                            </Row>
                        </Carte>
                        <Carte titre="Attributs" testid="carte-attributs">
                            <Form.List name="attributs">
                                {(champs, { add, remove }) => (
                                    <>
                                        {champs.map(({ key, name }) => {
                                            const nom = attributsSaisis?.[name]?.nom;
                                            return (
                                                <Row gutter={12} key={key} align="middle" className="zy-cms-attribut" data-testid="fiche-attribut">
                                                    <Col xs={24} md={6}>
                                                        <Form.Item name={[name, 'nom']} label="Attribut" rules={[{ required: true, message: 'Nom requis.' }]}>
                                                            <AutoComplete options={(f.attributs_disponibles || []).map((a) => ({ value: a.nom }))} placeholder="Couleur" />
                                                        </Form.Item>
                                                    </Col>
                                                    <Col xs={24} md={10}>
                                                        <Form.Item name={[name, 'valeurs']} label="Valeurs">
                                                            <Select mode="tags" tokenSeparators={[',']} options={(valeursConnues[nom] || []).map((x) => ({ value: x, label: x }))} placeholder="Rouge, Bleu" />
                                                        </Form.Item>
                                                    </Col>
                                                    <Col xs={8} md={3}><Form.Item name={[name, 'visible']} label="Affiché" valuePropName="checked" initialValue><Switch size="small" /></Form.Item></Col>
                                                    <Col xs={10} md={3}><Form.Item name={[name, 'variation']} label="Sert aux variantes" valuePropName="checked"><Switch size="small" /></Form.Item></Col>
                                                    <Col xs={6} md={2}><Button danger type="text" onClick={() => remove(name)} aria-label="Retirer l'attribut"><i className="icon-cross" /></Button></Col>
                                                </Row>
                                            );
                                        })}
                                        <Button onClick={() => add({ nom: '', valeurs: [], visible: true, variation: false })} disabled={champs.length >= 20} data-testid="fiche-attribut-ajouter">
                                            <i className="icon-plus" /> Ajouter un attribut
                                        </Button>
                                    </>
                                )}
                            </Form.List>
                        </Carte>
                        <Carte titre={`Variantes (${f.variantes.length})`} testid="carte-variantes"
                            actions={
                                <span>
                                    {manquantes.length && f.variantes.length < 100 ? (
                                        <Button onClick={generer} loading={envoi === 'generer'} disabled={modifie} title={modifie ? 'Enregistrez d’abord la fiche' : ''} data-testid="variantes-generer">
                                            Créer les {Math.min(manquantes.length, 100 - f.variantes.length)} combinaisons
                                        </Button>
                                    ) : null}{' '}
                                    <Button type="primary" onClick={() => setVariante({})} disabled={modifie || f.variantes.length >= 100} data-testid="variante-nouvelle">Nouvelle variante</Button>
                                </span>
                            }>
                            {modifie ? <p className="zy-cms-aide">Enregistrez la fiche avant de modifier ses variantes.</p> : null}
                            <Table size="small" rowKey="id" dataSource={f.variantes} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 640 }}
                                locale={{ emptyText: 'Aucune variante : la fiche se vend telle quelle.' }}
                                columns={[
                                    { title: 'Variante', dataIndex: 'nom', render: (n, v) => (<>{v.image ? <img src={v.image} alt="" className="zy-cms-vignette zy-cms-vignette--carree" style={{ marginRight: 8 }} /> : null}<strong>{n}</strong></>) },
                                    { title: 'Référence', dataIndex: 'sku', render: (s) => s || '—' },
                                    { title: 'Prix', dataIndex: 'prix', align: 'right', render: (p) => (p ? euros(p) : <span style={{ color: '#999' }}>{euros(f.prix)}</span>) },
                                    { title: 'Stock', dataIndex: 'stock', align: 'right', render: (s) => s ?? '—' },
                                    { title: 'Proposée', dataIndex: 'actif', render: (a) => (a ? 'Oui' : 'Non') },
                                    {
                                        title: '', align: 'right', fixed: 'right', render: (_, v) => (
                                            <span style={{ whiteSpace: 'nowrap' }}>
                                                <Button size="small" onClick={() => setVariante(v)} disabled={modifie}>Modifier</Button>{' '}
                                                <Popconfirm title={`Supprimer « ${v.nom} » ?`} okText="Supprimer" cancelText="Annuler" okButtonProps={{ danger: true }} onConfirm={() => supprimerVariante(v)}>
                                                    <Button size="small" danger disabled={modifie} data-testid="variante-supprimer">Supprimer</Button>
                                                </Popconfirm>
                                            </span>
                                        ),
                                    },
                                ]} />
                        </Carte>
                    </Col>
                    <Col xs={24} xl={8}>
                        <Carte titre="Enregistrer">
                            <Fiche lignes={[
                                ['Statut', <Badge key="s" statut={statutFiche(f.statut)} />],
                                ['Vendeur', <Link key="v" href={`/espace-admin/utilisateurs/${f.vendeur_id}`}>{f.vendeur_email}</Link>],
                                f.boutique_id ? ['Boutique', <Link key="b" href={`/espace-admin/boutiques/${f.boutique_id}`}>Voir la boutique</Link>] : null,
                                ['Publiée le', date(f.publie_le, true)],
                            ]} />
                            <Button type="primary" htmlType="submit" block loading={envoi === 'enregistrer'} data-testid="fiche-enregistrer">Enregistrer la fiche</Button>
                            <p className="zy-cms-aide">Le statut ne change pas : publiez ou refusez avec les boutons du haut.</p>
                        </Carte>
                        <Carte titre="Images">
                            <Form.List name="images">
                                {(champs, { add, remove }) => (
                                    <>
                                        {champs.map(({ key, name }) => (
                                            <div key={key} className="zy-cms-ligne-image">
                                                <Form.Item name={name} noStyle><ChampImage testid="fiche-image" /></Form.Item>
                                                <Button danger type="text" onClick={() => remove(name)} aria-label="Retirer l'image"><i className="icon-cross" /></Button>
                                            </div>
                                        ))}
                                        <Button onClick={() => add('')} disabled={champs.length >= 12} data-testid="fiche-image-ajouter"><i className="icon-plus" /> Ajouter une image</Button>
                                    </>
                                )}
                            </Form.List>
                        </Carte>
                    </Col>
                </Row>
            </Form>
            <FenetreVariante edition={variante} fiche={f} fermer={() => setVariante(null)} enregistree={(r) => { setVariante(null); setDonnees(r); }} />
        </div>
    );
}
