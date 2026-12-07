'use client';
/**
 * Commandes de la Marketplace : liste (GET /admin/marketplace/commandes?statut=) et détail
 * (GET /admin/marketplace/commandes/{cid}) avec paiement, étape de chaque ligne (PUT …/lignes/{lid}),
 * enregistrement d'un remboursement (POST …/rembourser) et historique.
 */
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Alert, Button, Col, Input, Modal, Row, Select, Spin, Table, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, Fiche, Journal, date, demanderMotif, euros, useApi } from './commun';

const FILTRES = [
    ['', 'Toutes'],
    ['paid', 'Payées'],
    ['partially_refunded', 'Remboursées en partie'],
    ['refunded', 'Remboursées'],
    ['pending', 'En attente de paiement'],
    ['a_verifier', 'À vérifier'],
    ['failed', 'Paiement refusé'],
    ['canceled', 'Annulées'],
    ['expired', 'Expirées'],
];

export function ListeCommandes() {
    const router = useRouter();
    const chemin = usePathname();
    const statut = useSearchParams().get('statut') || '';
    const { donnees, erreur } = useApi(`/admin/marketplace/commandes?statut=${statut}`);
    const [q, setQ] = useState('');
    const items = useMemo(() => {
        const t = q.trim().toLowerCase();
        return (donnees?.items || []).filter(
            (c) => !t || c.numero.toLowerCase().includes(t) || (c.email || '').toLowerCase().includes(t) || c.lignes.some((l) => (l.boutique || '').toLowerCase().includes(t)),
        );
    }, [donnees, q]);
    return (
        <div className="ps-items-listing" data-testid="admin-commandes">
            <EnTete titre="Commandes" description="Statuts, paiements, étapes de livraison et remboursements" />
            <Carte>
                <div className="ps-section__header">
                    <Select value={statut} style={{ minWidth: 220 }} data-testid="filtre-commandes"
                        onChange={(v) => router.push(v ? `${chemin}?statut=${v}` : chemin)} options={FILTRES.map(([value, label]) => ({ value, label }))} />
                    <Input.Search value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, e-mail de l'acheteur ou boutique" allowClear style={{ maxWidth: 360 }} />
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <Table rowKey="id" dataSource={items} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 900 }}
                        locale={{ emptyText: 'Aucune commande.' }}
                        columns={[
                            { title: 'N°', dataIndex: 'numero', render: (n, c) => <Link href={`/espace-admin/commandes/${c.id}`} data-testid="commande-lien"><strong>{n}</strong></Link> },
                            { title: 'Date', dataIndex: 'creee_le', render: (d) => date(d, true) },
                            { title: 'Acheteur', dataIndex: 'email' },
                            { title: 'Boutiques', render: (_, c) => [...new Set(c.lignes.map((l) => l.boutique))].join(', ') },
                            { title: 'Montant', dataIndex: 'montant', align: 'right', render: (m) => euros(m) },
                            { title: 'Paiement', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                            { title: 'Étapes', render: (_, c) => [...new Set(c.lignes.map((l) => l.statut))].map((s) => <Badge key={s} statut={s} />) },
                        ]} />
                ) : null}
            </Carte>
        </div>
    );
}

const ETAPES = [
    ['a_preparer', 'À préparer'],
    ['expediee', 'Expédiée'],
    ['livree', 'Livrée'],
    ['annulee', 'Annulée'],
];

function Rembourser({ commande, fermer, fait }) {
    const rembousables = commande.lignes.filter((l) => l.payee_le && l.statut !== 'remboursee');
    const [choix, setChoix] = useState(rembousables.map((l) => l.id));
    const [motif, setMotif] = useState('');
    const [envoi, setEnvoi] = useState(false);
    const montant = rembousables.filter((l) => choix.includes(l.id)).reduce((s, l) => s + l.total + l.frais_port, 0);
    const valider = async () => {
        setEnvoi(true);
        try {
            const r = await call(`/admin/marketplace/commandes/${commande.id}/rembourser`, 'POST', { lignes: choix, motif });
            Modal.info({ title: `Remboursement enregistré : ${euros(r.remboursement.montant)}`, content: `${r.remboursement.rappel} (${r.remboursement.prestataire})` });
            fait(r);
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi(false);
        }
    };
    return (
        <Modal open title="Enregistrer un remboursement" onCancel={fermer} okText={`Rembourser ${euros(montant)}`} cancelText="Annuler"
            okButtonProps={{ danger: true, disabled: !choix.length || motif.trim().length < 3, loading: envoi, 'data-testid': 'remboursement-valider' }} onOk={valider}>
            <Alert type="warning" showIcon style={{ marginBottom: 12 }}
                message="Zayado enregistre le remboursement (lignes retirées des ventes du vendeur, rendez-vous annulés, acheteur et vendeur prévenus). Le virement retour se fait ensuite depuis le tableau de bord du prestataire de paiement." />
            <Table size="small" rowKey="id" pagination={false} dataSource={rembousables}
                rowSelection={{ selectedRowKeys: choix, onChange: setChoix }}
                columns={[
                    { title: 'Article', dataIndex: 'titre' },
                    { title: 'Boutique', dataIndex: 'boutique' },
                    { title: 'Montant', align: 'right', render: (_, l) => euros(l.total + l.frais_port) },
                ]} />
            <Input.TextArea rows={2} style={{ marginTop: 12 }} maxLength={500} placeholder="Motif (obligatoire, communiqué à l'acheteur)"
                value={motif} onChange={(e) => setMotif(e.target.value)} data-testid="remboursement-motif" />
        </Modal>
    );
}

export function FicheCommande({ cid }) {
    const { donnees: c, erreur, recharger, setDonnees } = useApi(`/admin/marketplace/commandes/${cid}`);
    const [remb, setRemb] = useState(false);
    const [envoi, setEnvoi] = useState('');
    if (c === null) return <Spin />;
    if (c === false) return <p className="zy-admin-vide" data-testid="fiche-erreur">{erreur}</p>;

    const etape = async (l, valeur) => {
        let motif = '';
        if (valeur === 'annulee') {
            motif = await demanderMotif({ titre: `Annuler « ${l.titre} »`, obligatoire: true, danger: true });
            if (motif === null) return;
        }
        setEnvoi(l.id);
        try {
            setDonnees(await call(`/admin/marketplace/commandes/${cid}/lignes/${l.id}`, 'PUT', { etape: valeur, motif }));
            message.success('Étape mise à jour.');
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi('');
        }
    };
    const a = c.adresse || {};
    const remboursable = ['paid', 'partially_refunded'].includes(c.statut) && c.lignes.some((l) => l.payee_le && l.statut !== 'remboursee');

    return (
        <div data-testid="admin-fiche-commande">
            <EnTete titre={`Commande ${c.numero}`} description={`Passée le ${date(c.creee_le, true)} · ${c.email}`} retour={{ href: '/espace-admin/commandes', libelle: 'Commandes' }}>
                <Badge statut={c.statut} />
                {remboursable ? (
                    <Button danger onClick={() => setRemb(true)} data-testid="ouvrir-remboursement">
                        Rembourser
                    </Button>
                ) : null}
            </EnTete>
            {c.simulation ? <Alert type="info" showIcon style={{ marginBottom: 20 }} message="Commande de démonstration (paiement simulé)." /> : null}
            <Row gutter={[24, 0]}>
                <Col xs={24} xl={16}>
                    <Carte titre="Articles" testid="carte-lignes">
                        <Table rowKey="id" dataSource={c.lignes} pagination={false} scroll={{ x: 760 }}
                            columns={[
                                { title: 'Article', dataIndex: 'titre', render: (t, l) => <><strong>{t}</strong><div style={{ fontSize: 12, color: '#8a93a8' }}>{l.type === 'service' ? 'Service' : 'Produit'} · {l.quantite} × {euros(l.prix_unitaire)}</div></> },
                                { title: 'Boutique', dataIndex: 'boutique', render: (b, l) => <>{b}<div style={{ fontSize: 12 }}><Link href={`/espace-admin/utilisateurs/${l.vendeur_id}`}>{l.vendeur_email}</Link></div></> },
                                { title: 'Montant', align: 'right', render: (_, l) => euros(l.total + l.frais_port) },
                                { title: 'Commission', dataIndex: 'commission_taux', align: 'right', render: (t) => (t != null ? `${t} %` : '—') },
                                {
                                    title: 'Étape',
                                    dataIndex: 'statut',
                                    render: (s, l) =>
                                        l.payee_le && s !== 'remboursee' ? (
                                            <Select size="small" value={s} style={{ minWidth: 140 }} loading={envoi === l.id} onChange={(v) => etape(l, v)}
                                                options={ETAPES.map(([value, label]) => ({ value, label }))} data-testid="ligne-etape" />
                                        ) : (
                                            <Badge statut={s} />
                                        ),
                                },
                            ]} />
                        {c.lignes.some((l) => l.numero_suivi) ? (
                            <p style={{ marginTop: 12 }}>
                                Suivi : {c.lignes.filter((l) => l.numero_suivi).map((l) => `${l.boutique} · ${l.transporteur} ${l.numero_suivi}`).join(' — ')}
                            </p>
                        ) : null}
                    </Carte>
                    {c.rendez_vous.length ? (
                        <Carte titre="Rendez-vous liés" testid="carte-rdv-commande">
                            <Table size="small" rowKey="id" pagination={false} dataSource={c.rendez_vous}
                                columns={[
                                    { title: 'Service', dataIndex: 'titre' },
                                    { title: 'Quand', dataIndex: 'debut_local' },
                                    { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                                ]} />
                        </Carte>
                    ) : null}
                </Col>
                <Col xs={24} xl={8}>
                    <Carte titre="Paiement" testid="carte-paiement">
                        <Fiche lignes={[
                            ['Montant', euros(c.montant)],
                            ['Sous-total', c.sous_total != null ? euros(c.sous_total) : null],
                            ['Frais de port', c.frais_port != null ? euros(c.frais_port) : null],
                            ['Prestataire', c.paiement.prestataire],
                            ['Référence', c.paiement.reference || '—'],
                            ['Statut', <Badge key="s" statut={c.statut} />],
                        ]} />
                    </Carte>
                    <Carte titre="Livraison">
                        <Fiche lignes={[
                            ['Nom', a.nom],
                            ['Adresse', [a.adresse, a.complement].filter(Boolean).join(', ') || null],
                            ['Ville', [a.code_postal, a.ville].filter(Boolean).join(' ') || null],
                            ['Pays', a.pays],
                            ['Téléphone', a.telephone],
                        ]} />
                    </Carte>
                    <Carte titre="Historique" testid="carte-journal">
                        <Journal items={c.journal} />
                    </Carte>
                </Col>
            </Row>
            {remb ? (
                <Rembourser commande={c} fermer={() => setRemb(false)} fait={(r) => { setRemb(false); setDonnees(r); recharger(); }} />
            ) : null}
        </div>
    );
}
