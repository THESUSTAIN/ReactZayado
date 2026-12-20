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

/* Pages applicatives de la vitrine (routes du site sans fiche CMS) : listées pour que l'inventaire soit complet.
   Elles ne se modifient pas ici ; leur contenu est produit par la Marketplace. Liste tirée des routes de src/app. */
const PAGES_APPLICATIVES = [
    ['Recherche globale', '/recherche'], ['Recherche dans la Marketplace', '/search'], ['Rayon (catégorie)', '/category/…'],
    ['Boutique d’un vendeur', '/store/…'], ['Devenir vendeur', '/vendor/become-a-vendor'], ['Inscription vendeur', '/vendor/onboarding'],
    ['Connexion', '/login'], ['Connexion (compte)', '/account/login'], ['Créer un compte', '/account/register'],
    ['Mon compte', '/account/my-account'], ['Mes informations', '/account/user-information'], ['Mes commandes', '/account/orders'],
    ['Détail d’une commande', '/account/orders/…'], ['Paiement réussi', '/account/payment-success'], ['Mes rendez-vous', '/account/appointments'],
    ['Messages', '/account/messages'], ['Espace client', '/espace-client'], ['Vérification de l’e-mail', '/auth/verifier-email'],
];

const sansAccents = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TYPES = [
    { value: 'toutes', label: 'Toutes' }, { value: 'systeme', label: 'Pages système' }, { value: 'libres', label: 'Pages libres' },
    { value: 'vitrine', label: 'Vitrine (Page Builder)' }, { value: 'applicatives', label: 'Pages applicatives' },
];

/** Inventaire unifié : pages du CMS, pages de la vitrine (Page Builder) et pages applicatives. */
function inventaire(cms, builder) {
    const lignes = [];
    for (const p of cms || []) {
        lignes.push({
            cle: `page:${p.id}`, id: p.id, titre: p.titre, slug: p.slug, adresse: adressePage(p), statut: p.statut, maj_le: p.maj_le,
            famille: p.systeme ? 'systeme' : 'libres', type: p.systeme ? (p.editable ? 'Système · contenu' : 'Système · fonctionnelle') : 'Libre',
            fiche: `/espace-admin/cms/pages/${p.id}`, builder: `page:${p.id}`, systeme: p.systeme,
        });
    }
    for (const v of builder?.vitrine || []) {
        lignes.push({
            cle: `vitrine:${v.id}`, id: v.id, titre: v.titre, slug: v.id, adresse: v.adresse,
            statut: v.builder_publie ? 'publie' : v.builder_statut ? 'brouillon' : 'defaut', maj_le: v.builder_maj_le,
            famille: 'vitrine', type: 'Vitrine · Page Builder', builder: `vitrine:${v.id}`,
        });
    }
    const connues = new Set(lignes.map((l) => l.adresse));
    for (const [titre, adresse] of PAGES_APPLICATIVES) {
        if (connues.has(adresse)) continue;
        lignes.push({ cle: `app:${adresse}`, id: adresse, titre, slug: adresse, adresse, statut: 'publie', famille: 'applicatives', type: 'Applicative' });
    }
    return lignes;
}

export function ListePages() {
    const router = useRouter();
    const { donnees, erreur } = useApi(BASE);
    const { donnees: builder } = useApi('/admin/marketplace/builder/pages');
    const [filtre, setFiltre] = useState('toutes');
    const [recherche, setRecherche] = useState('');
    // Pagination contrôlée : le nombre de lignes choisi (10, 20, 50, 100) est réellement appliqué.
    const [pagination, setPagination] = useState({ current: 1, pageSize: 20 });
    const toutes = useMemo(() => (donnees ? inventaire(donnees.items, builder || null) : []), [donnees, builder]);
    const items = useMemo(() => {
        const q = sansAccents(recherche.trim());
        return toutes.filter((p) => (filtre === 'toutes' || p.famille === filtre)
            && (!q || [p.titre, p.slug, p.adresse].some((x) => sansAccents(x).includes(q))));
    }, [toutes, filtre, recherche]);
    // Recherche ou filtre modifié : retour à la première page (sinon une page vide pouvait masquer les résultats).
    useEffect(() => setPagination((pg) => ({ ...pg, current: 1 })), [filtre, recherche]);

    return (
        <div data-testid="admin-cms-pages">
            <EnTete titre="Pages" description="Toutes les pages du site : système, libres, vitrine (Page Builder) et applicatives">
                <Button type="primary" onClick={() => router.push('/espace-admin/cms/pages/nouvelle')} data-testid="page-nouvelle">
                    <i className="icon-plus" /> Nouvelle page
                </Button>
            </EnTete>
            <Carte>
                <div className="ps-section__header" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <Input.Search allowClear value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher par nom, titre ou adresse"
                        style={{ maxWidth: 360 }} data-testid="pages-recherche" aria-label="Rechercher une page" />
                    <Segmented value={filtre} onChange={setFiltre} data-testid="filtre-pages" options={TYPES} />
                    <span style={{ marginLeft: 'auto', opacity: 0.7 }} data-testid="pages-compte">{items.length} page{items.length > 1 ? 's' : ''} sur {toutes.length}</span>
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="cle" dataSource={items} scroll={{ x: 820 }} locale={{ emptyText: recherche ? 'Aucune page ne correspond à la recherche.' : 'Aucune page.' }}
                        pagination={{
                            ...pagination, total: items.length, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'],
                            showTotal: (t, [a, b]) => `${a}–${b} sur ${t}`, locale: { items_per_page: '/ page' },
                            onChange: (current, pageSize) => setPagination((pg) => ({ current: pageSize !== pg.pageSize ? 1 : current, pageSize })),
                        }}
                        columns={[
                            {
                                title: 'Titre', dataIndex: 'titre', sorter: (a, b) => sansAccents(a.titre).localeCompare(sansAccents(b.titre)), render: (t, p) => (
                                    p.fiche ? (
                                        <Link href={p.fiche} data-testid="page-lien">
                                            {p.systeme ? <i className="icon-lock" title="Page système" style={{ marginRight: 6 }} /> : null}
                                            <strong>{t}</strong>
                                        </Link>
                                    ) : <strong>{t}</strong>
                                ),
                            },
                            { title: 'Adresse', dataIndex: 'adresse', render: (a) => (a.includes('…') ? <code>{a}</code> : <a href={a} target="_blank" rel="noreferrer">{a}</a>) },
                            { title: 'Type', dataIndex: 'type' },
                            { title: 'Statut', dataIndex: 'statut', render: (s) => (s === 'defaut' ? <span>Mise en page d’origine</span> : <Badge statut={s} />) },
                            { title: 'Modifiée le', dataIndex: 'maj_le', render: (d) => (d ? date(d, true) : '—') },
                            {
                                title: 'Actions', key: 'actions', fixed: 'right', render: (_, p) => (p.builder ? (
                                    <Link href={`/page-builder?cle=${encodeURIComponent(p.builder)}`} className="ps-btn ps-btn--sm zy-btn-builder" data-testid={`page-builder-${p.slug}`}>
                                        <i className="icon-pencil-ruler" /> Éditer avec Page Builder
                                    </Link>
                                ) : <span style={{ opacity: 0.6 }}>Contenu produit par la Marketplace</span>),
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
