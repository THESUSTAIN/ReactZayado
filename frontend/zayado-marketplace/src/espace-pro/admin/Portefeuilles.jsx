'use client';
/**
 * Portefeuilles des vendeurs : soldes et commissions (GET /admin/vendeurs/finances, qui fait foi), taux de commission
 * (PUT /admin/vendeurs/commission et /admin/vendeurs/{uid}/commission), demandes de retrait
 * (GET /admin/vendeurs/reversements, POST …/{rid}/valider|payer|refuser) et historique d'un vendeur
 * (GET /admin/marketplace/portefeuilles/{uid}). Chaque action est journalisée côté serveur.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { Button, Col, InputNumber, Modal, Row, Segmented, Space, Spin, Table, Tabs, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, Fiche, date, demanderMotif, euros, useApi } from './commun';

function Taux({ titre, valeur, perso, chemin, apres, testid }) {
    const [ouvert, setOuvert] = useState(false);
    const [taux, setTaux] = useState(valeur);
    const [envoi, setEnvoi] = useState(false);
    const enregistrer = async (t) => {
        setEnvoi(true);
        try {
            await call(chemin, 'PUT', { taux: t });
            message.success('Taux de commission enregistré.');
            setOuvert(false);
            apres();
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi(false);
        }
    };
    return (
        <>
            <Button size="small" onClick={() => { setTaux(valeur); setOuvert(true); }} data-testid={testid}>
                {valeur} %{perso ? ' (personnalisé)' : ''}
            </Button>
            <Modal open={ouvert} title={titre} onCancel={() => setOuvert(false)} footer={null} destroyOnHidden>
                <p>S'applique aux prochaines ventes ; chaque vente déjà payée garde le taux du jour de son paiement.</p>
                <Space>
                    <InputNumber min={0} max={100} step={0.5} value={taux} onChange={setTaux} suffix="%" data-testid="taux-valeur" />
                    <Button type="primary" loading={envoi} onClick={() => enregistrer(taux)} data-testid="taux-enregistrer">Enregistrer</Button>
                    {perso !== undefined && perso ? <Button onClick={() => enregistrer(null)}>Revenir au taux global</Button> : null}
                </Space>
            </Modal>
        </>
    );
}

function Soldes() {
    const { donnees: f, erreur, recharger } = useApi('/admin/vendeurs/finances');
    if (f === null) return <Spin />;
    if (f === false) return <p className="zy-admin-vide">{erreur}</p>;
    const total = (k) => f.vendeurs.reduce((s, v) => s + (Number(v[k]) || 0), 0);
    return (
        <>
            <Row gutter={[20, 20]} style={{ marginBottom: 20 }}>
                {[
                    ['Ventes brutes', total('ca_brut'), 'icon-cash-euro'],
                    ['Commissions Zayado', total('commission_montant'), 'icon-wallet'],
                    ['Déjà versé', total('reverse'), 'icon-history'],
                    ['Solde à verser', total('solde_disponible'), 'icon-store'],
                ].map(([l, v, i]) => (
                    <Col key={l} xs={24} md={12} xl={6}>
                        <div className="ps-block--stat">
                            <div className="ps-block__left"><span><i className={i} /></span></div>
                            <div className="ps-block__content"><p>{l}</p><h4>{euros(v)}</h4></div>
                        </div>
                    </Col>
                ))}
            </Row>
            <Carte titre="Soldes des vendeurs" testid="carte-soldes"
                actions={<span>Taux global : <Taux titre="Taux de commission global" valeur={f.taux_defaut} chemin="/admin/vendeurs/commission" apres={recharger} testid="taux-global" /></span>}>
                <Table rowKey="user_id" dataSource={f.vendeurs} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 1000 }}
                    locale={{ emptyText: 'Aucun vendeur.' }}
                    columns={[
                        { title: 'Vendeur', dataIndex: 'email', render: (e, v) => <Link href={`/espace-admin/portefeuilles/${v.user_id}`} data-testid="portefeuille-lien"><strong>{e}</strong></Link> },
                        { title: 'Ventes', dataIndex: 'ventes_nb', align: 'right' },
                        { title: 'Brut', dataIndex: 'ca_brut', align: 'right', render: euros },
                        {
                            title: 'Commission',
                            dataIndex: 'commission_taux',
                            render: (t, v) => <Taux titre={`Commission de ${v.email}`} valeur={t} perso={v.commission_perso} chemin={`/admin/vendeurs/${v.user_id}/commission`} apres={recharger} />,
                        },
                        { title: 'Commission due', dataIndex: 'commission_montant', align: 'right', render: euros },
                        { title: 'Net', dataIndex: 'net', align: 'right', render: euros },
                        { title: 'Versé', dataIndex: 'reverse', align: 'right', render: euros },
                        { title: 'En cours', dataIndex: 'en_cours', align: 'right', render: euros },
                        { title: 'Disponible', dataIndex: 'solde_disponible', align: 'right', render: (m) => <strong>{euros(m)}</strong> },
                    ]} />
            </Carte>
        </>
    );
}

function Retraits() {
    const [statut, setStatut] = useState('demande');
    const { donnees, erreur, recharger } = useApi(`/admin/vendeurs/reversements?statut=${statut === 'tous' ? '' : statut}`);
    const [envoi, setEnvoi] = useState('');
    const agir = async (r, action) => {
        const libelles = { valider: 'Valider le retrait', payer: 'Marquer comme payé', refuser: 'Refuser le retrait' };
        const note = await demanderMotif({
            titre: `${libelles[action]} · ${euros(r.montant)}`,
            texte: action === 'payer' ? `Confirmez que le virement vers ${r.iban || r.iban_masque} a bien été fait. Le vendeur est prévenu.` : '',
            obligatoire: action === 'refuser',
            danger: action === 'refuser',
            bouton: libelles[action],
        });
        if (note === null) return;
        setEnvoi(r.id);
        try {
            await call(`/admin/vendeurs/reversements/${r.id}/${action}`, 'POST', { note });
            message.success('Retrait mis à jour.');
            recharger();
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi('');
        }
    };
    return (
        <Carte titre="Demandes de retrait" testid="carte-retraits"
            actions={<Segmented value={statut} onChange={setStatut} data-testid="filtre-retraits"
                options={[{ value: 'demande', label: 'À traiter' }, { value: 'valide', label: 'Validés' }, { value: 'paye', label: 'Payés' }, { value: 'refuse', label: 'Refusés' }, { value: 'tous', label: 'Tous' }]} />}>
            {donnees === null ? <Spin /> : null}
            {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
            {donnees ? (
                <Table rowKey="id" dataSource={donnees.items} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 900 }}
                    locale={{ emptyText: 'Aucune demande.' }}
                    columns={[
                        { title: 'Demandé le', dataIndex: 'demande_le', render: (d) => date(d, true) },
                        { title: 'Vendeur', dataIndex: 'email', render: (e, r) => <Link href={`/espace-admin/portefeuilles/${r.user_id}`}>{e}</Link> },
                        { title: 'Montant', dataIndex: 'montant', align: 'right', render: (m) => <strong>{euros(m)}</strong> },
                        { title: 'Compte', render: (_, r) => (r.iban ? <>{r.titulaire}<div style={{ fontSize: 12 }}>{r.iban}</div></> : r.iban_masque) },
                        { title: 'Statut', dataIndex: 'statut', render: (s, r) => <><Badge statut={s} />{r.note ? <div style={{ fontSize: 12 }}>{r.note}</div> : null}</> },
                        {
                            title: '',
                            render: (_, r) => (
                                <Space>
                                    {r.statut === 'demande' ? <Button size="small" type="primary" loading={envoi === r.id} onClick={() => agir(r, 'valider')} data-testid="retrait-valider">Valider</Button> : null}
                                    {r.statut === 'valide' ? <Button size="small" type="primary" loading={envoi === r.id} onClick={() => agir(r, 'payer')} data-testid="retrait-payer">Payé</Button> : null}
                                    {['demande', 'valide'].includes(r.statut) ? <Button size="small" danger onClick={() => agir(r, 'refuser')} data-testid="retrait-refuser">Refuser</Button> : null}
                                </Space>
                            ),
                        },
                    ]} />
            ) : null}
        </Carte>
    );
}

export function ListePortefeuilles() {
    return (
        <div className="ps-items-listing" data-testid="admin-portefeuilles">
            <EnTete titre="Portefeuilles" description="Soldes des vendeurs, commissions et demandes de retrait" />
            <Tabs
                items={[
                    { key: 'soldes', label: 'Soldes et commissions', children: <Soldes /> },
                    { key: 'retraits', label: 'Retraits', children: <Retraits /> },
                ]}
            />
        </div>
    );
}

export function FichePortefeuille({ uid }) {
    const { donnees: p, erreur } = useApi(`/admin/marketplace/portefeuilles/${uid}`);
    if (p === null) return <Spin />;
    if (p === false) return <p className="zy-admin-vide" data-testid="fiche-erreur">{erreur}</p>;
    return (
        <div data-testid="admin-fiche-portefeuille">
            <EnTete titre={`Portefeuille · ${p.vendeur.email}`} description="Ventes Marketplace payées et demandes de retrait"
                retour={{ href: '/espace-admin/portefeuilles', libelle: 'Portefeuilles' }}>
                <Link href={`/espace-admin/utilisateurs/${uid}`}>Fiche du compte</Link>
            </EnTete>
            <Row gutter={[24, 0]}>
                <Col xs={24} xl={8}>
                    <Carte titre="Totaux">
                        <Fiche lignes={[
                            ['Ventes (hors remboursées)', euros(p.totaux.ventes)],
                            ['Commissions Zayado', euros(p.totaux.commissions)],
                            ['Remboursé', euros(p.totaux.rembourse)],
                            ['Retraits payés', euros(p.retraits.filter((r) => r.statut === 'paye').reduce((s, r) => s + r.montant, 0))],
                        ]} />
                        <p style={{ marginTop: 12, fontSize: 12 }}>Le solde disponible fait foi dans l'onglet « Soldes et commissions ».</p>
                    </Carte>
                    <Carte titre="Retraits" testid="carte-retraits-vendeur">
                        <Table size="small" rowKey="id" pagination={false} dataSource={p.retraits} locale={{ emptyText: 'Aucun retrait.' }}
                            columns={[
                                { title: 'Le', dataIndex: 'demande_le', render: (d) => date(d) },
                                { title: 'Montant', dataIndex: 'montant', align: 'right', render: euros },
                                { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                            ]} />
                    </Carte>
                </Col>
                <Col xs={24} xl={16}>
                    <Carte titre={`Ventes (${p.ventes.length})`} testid="carte-ventes-vendeur">
                        <Table size="small" rowKey={(v, i) => `${v.commande_id}-${i}`} dataSource={p.ventes} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 760 }}
                            locale={{ emptyText: 'Aucune vente payée.' }}
                            columns={[
                                { title: 'Payée le', dataIndex: 'le', render: (d) => date(d) },
                                { title: 'Commande', dataIndex: 'numero', render: (n, v) => <Link href={`/espace-admin/commandes/${v.commande_id}`}>{n}</Link> },
                                { title: 'Article', dataIndex: 'libelle' },
                                { title: 'Montant', dataIndex: 'montant', align: 'right', render: euros },
                                { title: 'Commission', align: 'right', render: (_, v) => `${euros(v.commission)} (${v.commission_taux} %)` },
                                { title: 'Net', dataIndex: 'net', align: 'right', render: euros },
                                { title: 'Étape', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                            ]} />
                    </Carte>
                </Col>
            </Row>
        </div>
    );
}
