'use client';
/**
 * Rendez-vous des services : liste (GET /admin/marketplace/rendez-vous?statut=&periode=&vendeur_id=&page=),
 * marquer réalisé ou annuler avec motif (POST …/{rid}/statut, client et vendeur prévenus), et agenda d'un vendeur
 * (GET /admin/marketplace/vendeurs/{uid}/agenda : disponibilités hebdomadaires et absences, en lecture).
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button, Drawer, Pagination, Segmented, Select, Space, Spin, Table, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, date, demanderMotif, useApi } from './commun';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function Agenda({ vendeur, fermer }) {
    const { donnees: a, erreur } = useApi(vendeur ? `/admin/marketplace/vendeurs/${vendeur.id}/agenda` : null);
    return (
        <Drawer open={!!vendeur} onClose={fermer} title={`Agenda · ${vendeur?.email || ''}`} width={420} destroyOnHidden>
            {a === null ? <Spin /> : null}
            {a === false ? <p>{erreur}</p> : null}
            {a ? (
                <div data-testid="agenda-vendeur">
                    <h4>Disponibilités ({a.fuseau})</h4>
                    {a.disponibilites.length ? (
                        <ul>
                            {JOURS.map((j, i) => {
                                const plages = a.disponibilites.filter((d) => d.jour === i);
                                return plages.length ? (
                                    <li key={j}>
                                        <strong>{j}</strong> : {plages.map((d) => `${d.debut}–${d.fin}`).join(', ')}
                                    </li>
                                ) : null;
                            })}
                        </ul>
                    ) : (
                        <p>Aucune disponibilité réglée : le vendeur n'est pas réservable.</p>
                    )}
                    <h4>Absences à venir</h4>
                    {a.absences.length ? (
                        <ul>
                            {a.absences.map((x) => (
                                <li key={x.id}>
                                    {date(x.debut, true)} → {date(x.fin, true)} {x.motif ? `· ${x.motif}` : ''}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p>Aucune absence prévue.</p>
                    )}
                    <p style={{ fontSize: 12 }}>Le vendeur règle ses horaires dans son espace (onglet Rendez-vous).</p>
                </div>
            ) : null}
        </Drawer>
    );
}

export default function RendezVous() {
    const router = useRouter();
    const chemin = usePathname();
    const params = useSearchParams();
    const statut = params.get('statut') || '';
    const periode = params.get('periode') || 'a_venir';
    const vendeurId = params.get('vendeur_id') || '';
    const page = Number(params.get('page') || 1);
    const { donnees, erreur, recharger } = useApi(`/admin/marketplace/rendez-vous?statut=${statut}&periode=${periode}&vendeur_id=${vendeurId}&page=${page}`);
    const [agenda, setAgenda] = useState(null);
    const [envoi, setEnvoi] = useState('');

    const aller = (maj) => {
        const p = new URLSearchParams({ statut, periode, vendeur_id: vendeurId, page: String(page), ...maj });
        [...p.entries()].forEach(([k, v]) => (!v || (k === 'page' && v === '1') || (k === 'periode' && v === 'a_venir')) && p.delete(k));
        router.push(`${chemin}${p.toString() ? `?${p}` : ''}`);
    };
    const changer = async (r, nouveau) => {
        let motif = '';
        if (nouveau === 'annule') {
            motif = await demanderMotif({ titre: `Annuler « ${r.titre} » du ${r.debut_local}`, texte: 'Le motif est envoyé au client et au vendeur.', obligatoire: true, danger: true });
            if (motif === null) return;
        }
        setEnvoi(r.id);
        try {
            await call(`/admin/marketplace/rendez-vous/${r.id}/statut`, 'POST', { statut: nouveau, motif });
            message.success(nouveau === 'annule' ? 'Rendez-vous annulé, client et vendeur prévenus.' : 'Rendez-vous marqué réalisé.');
            recharger();
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi('');
        }
    };

    return (
        <div className="ps-items-listing" data-testid="admin-rendez-vous">
            <EnTete titre="Rendez-vous" description="Réservations des services, statuts, annulations et disponibilités des vendeurs" />
            <Carte>
                <div className="ps-section__header">
                    <div className="ps-section__filter">
                        <Segmented value={periode} onChange={(v) => aller({ periode: v, page: '1' })} data-testid="filtre-periode"
                            options={[{ value: 'a_venir', label: 'À venir' }, { value: 'passes', label: 'Passés' }, { value: 'tous', label: 'Tous' }]} />
                        <Select value={statut} style={{ minWidth: 180 }} onChange={(v) => aller({ statut: v, page: '1' })} data-testid="filtre-statut-rdv"
                            options={[{ value: '', label: 'Tous les statuts' }, { value: 'en_attente', label: 'En attente' }, { value: 'confirme', label: 'Confirmés' },
                                { value: 'realise', label: 'Réalisés' }, { value: 'annule', label: 'Annulés' }]} />
                    </div>
                    {vendeurId ? <Button onClick={() => aller({ vendeur_id: '', page: '1' })}>Tous les vendeurs</Button> : null}
                </div>
                {donnees === null ? <Spin /> : null}
                {donnees === false ? <p className="zy-admin-vide">{erreur}</p> : null}
                {donnees ? (
                    <>
                        <Table rowKey="id" dataSource={donnees.items} pagination={false} scroll={{ x: 1000 }} locale={{ emptyText: 'Aucun rendez-vous.' }}
                            columns={[
                                { title: 'Quand', dataIndex: 'debut_local', render: (d) => <strong>{d}</strong> },
                                { title: 'Service', dataIndex: 'titre', render: (t, r) => <>{t}<div style={{ fontSize: 12, color: '#8a93a8' }}>{r.boutique} · {r.modalite}</div></> },
                                {
                                    title: 'Vendeur',
                                    dataIndex: 'vendeur_email',
                                    render: (e, r) => (
                                        <div>
                                            <Link href={`/espace-admin/utilisateurs/${r.vendeur_id}`}>{e}</Link>
                                            <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setAgenda({ id: r.vendeur_id, email: e })} data-testid="voir-agenda">
                                                Agenda
                                            </Button>
                                        </div>
                                    ),
                                },
                                { title: 'Client', dataIndex: 'client_email', render: (e, r) => <Link href={`/espace-admin/utilisateurs/${r.client_id}`}>{e}</Link> },
                                { title: 'Commande', dataIndex: 'commande_id', render: (c) => (c ? <Link href={`/espace-admin/commandes/${c}`}>{c.split('-')[0].toUpperCase()}</Link> : '—') },
                                { title: 'Statut', dataIndex: 'statut', render: (s, r) => <><Badge statut={s} />{r.motif_annulation ? <div style={{ fontSize: 12 }}>{r.annule_par} · {r.motif_annulation}</div> : null}</> },
                                {
                                    title: '',
                                    render: (_, r) => (
                                        <Space>
                                            {r.statut === 'confirme' ? <Button size="small" loading={envoi === r.id} onClick={() => changer(r, 'realise')} data-testid="rdv-realise">Réalisé</Button> : null}
                                            {['en_attente', 'confirme'].includes(r.statut) ? <Button size="small" danger onClick={() => changer(r, 'annule')} data-testid="rdv-annuler">Annuler</Button> : null}
                                        </Space>
                                    ),
                                },
                            ]} />
                        <div className="ps-section__footer">
                            <p>{donnees.total} rendez-vous</p>
                            <Pagination current={donnees.page} pageSize={donnees.par_page} total={donnees.total} showSizeChanger={false} onChange={(p) => aller({ page: String(p) })} />
                        </div>
                    </>
                ) : null}
            </Carte>
            <Agenda vendeur={agenda} fermer={() => setAgenda(null)} />
        </div>
    );
}
