'use client';
/**
 * Fiche d'un utilisateur (GET /admin/marketplace/utilisateurs/{uid}) : identité, profils et actions.
 * - Compte Zayado : suspendre / rétablir (PUT …/compte, motif obligatoire pour suspendre).
 * - Profil CLIENT : retirer / rétablir l'accès (PUT /admin/marketplace/clients/{uid}).
 * - Profil VENDEUR : décisions (POST /admin/marketplace/vendeurs/{uid}/decision), boutiques, portefeuille, agenda.
 * - Rôle ADMIN Marketplace : accorder / retirer (PUT /admin/marketplace/administrateurs/{uid}).
 * Le serveur décide quelles actions sont possibles (champ « actions ») et revérifie tout.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { Button, Col, Row, Space, Spin, Table, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { Badge, Carte, EnTete, Fiche, Journal, date, demanderMotif, useApi } from './commun';

const DECISIONS = {
    valider: ['Valider la demande', false, 'primary'],
    refuser: ['Refuser la demande', true, 'danger'],
    suspendre: ['Suspendre le vendeur', true, 'danger'],
    reactiver: ['Réactiver le vendeur', false, 'primary'],
    attribuer: ['Attribuer le profil vendeur', false, 'default'],
    revoquer: ['Retirer le profil vendeur', true, 'danger'],
};

export default function FicheUtilisateur({ uid }) {
    const { donnees: f, erreur, recharger } = useApi(`/admin/marketplace/utilisateurs/${uid}`);
    const boutiques = useApi(f && f.profils.vendeur !== 'aucun' ? `/admin/marketplace/boutiques?vendeur_id=${uid}` : null);
    const [envoi, setEnvoi] = useState('');
    const monEmail = useSelector(({ user }) => user.email);

    const agir = async (cle, chemin, methode, corps) => {
        setEnvoi(cle);
        try {
            await call(chemin, methode, corps);
            message.success('Modification enregistrée.');
            recharger();
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi('');
        }
    };

    if (f === null) return <Spin />;
    if (f === false) return <p className="zy-admin-vide" data-testid="fiche-erreur">{erreur}</p>;
    const { identite: id, profils: p, actions } = f;

    const decision = async (d) => {
        const [libelle, obligatoire, ton] = DECISIONS[d];
        const motif = await demanderMotif({ titre: libelle, texte: obligatoire ? 'Ce motif est communiqué au vendeur.' : '', obligatoire, danger: ton === 'danger' });
        if (motif === null) return;
        agir(`v-${d}`, `/admin/marketplace/vendeurs/${uid}/decision`, 'POST', { decision: d, motif });
    };
    const compte = async (suspendu) => {
        const motif = await demanderMotif({
            titre: suspendu ? 'Suspendre le compte Zayado' : 'Rétablir le compte Zayado',
            texte: suspendu ? 'La personne ne pourra plus se connecter à aucune application Zayado.' : '',
            obligatoire: suspendu,
            danger: suspendu,
        });
        if (motif === null) return;
        agir('compte', `/admin/marketplace/utilisateurs/${uid}/compte`, 'PUT', { suspendu, motif });
    };
    const client = async (actif) => {
        const motif = await demanderMotif({ titre: actif ? "Rétablir l'accès client" : "Retirer l'accès client", obligatoire: !actif, danger: !actif });
        if (motif === null) return;
        agir('client', `/admin/marketplace/clients/${uid}`, 'PUT', { actif, motif });
    };
    const admin = (accorder) => agir('admin', `/admin/marketplace/administrateurs/${uid}`, 'PUT', { admin: accorder });
    const peutSuspendre = !p.admin_central && id.email !== monEmail;

    return (
        <div data-testid="admin-fiche-utilisateur">
            <EnTete titre={id.email} description={`Compte créé le ${date(id.cree_le)} · dernière connexion ${date(id.derniere_connexion, true)}`}
                retour={{ href: '/espace-admin/utilisateurs', libelle: 'Utilisateurs' }}>
                {id.bloque ? <Badge libelle="Compte suspendu" ton="danger" /> : <Badge libelle="Compte actif" ton="success" />}
            </EnTete>
            <Row gutter={[24, 0]}>
                <Col xs={24} xl={14}>
                    <Carte titre="Identité Zayado" testid="carte-identite"
                        actions={id.bloque ? (
                            <Button onClick={() => compte(false)} loading={envoi === 'compte'} data-testid="compte-retablir">Rétablir le compte</Button>
                        ) : peutSuspendre ? (
                            <Button danger onClick={() => compte(true)} loading={envoi === 'compte'} data-testid="compte-suspendre">Suspendre le compte</Button>
                        ) : null}>
                        <Fiche lignes={[
                            ['E-mail', id.email],
                            ['E-mail confirmé', id.email_verifie ? 'Oui' : 'Non'],
                            ['Rôle dans Zayado App', id.role_app],
                            id.bloque ? ['Motif de suspension', id.bloque_motif] : null,
                            ['Applications', Object.entries(id.applications).filter(([, v]) => v).map(([k]) => k).join(', ')],
                            ['Connexions externes', id.identites_externes.map((x) => x.fournisseur).join(', ') || 'Aucune'],
                        ]} />
                    </Carte>
                    <Carte titre="Profil client" testid="carte-client"
                        actions={actions.client ? (
                            <Button danger={actions.client === 'retirer'} onClick={() => client(actions.client === 'retablir')} loading={envoi === 'client'} data-testid={`client-${actions.client}`}>
                                {actions.client === 'retirer' ? "Retirer l'accès" : "Rétablir l'accès"}
                            </Button>
                        ) : null}>
                        <Fiche lignes={[
                            ['Accès client', p.client ? <Badge libelle="Actif" ton="success" /> : <Badge libelle="Retiré" ton="danger" />],
                            ['Client depuis', date(f.client.depuis)],
                            ['Origine', f.client.origine],
                            ['Commandes payées', f.activite.commandes],
                            ['Dernière commande', date(f.activite.derniere_commande)],
                        ]} />
                    </Carte>
                    <Carte titre="Profil vendeur" testid="carte-vendeur"
                        actions={p.vendeur !== 'aucun' ? (
                            <Space wrap>
                                <Link href={`/espace-admin/portefeuilles/${uid}`}>Portefeuille</Link>
                                <Link href={`/espace-admin/rendez-vous?vendeur_id=${uid}&periode=tous`}>Rendez-vous</Link>
                            </Space>
                        ) : null}>
                        <Fiche lignes={[
                            ['Statut', <Badge key="s" statut={p.vendeur} />],
                            ['Demande le', date(f.vendeur.demande_le)],
                            ['Décidé le', f.vendeur.decide_le ? `${date(f.vendeur.decide_le)} · ${f.vendeur.decide_par || ''}` : null],
                            f.vendeur.motif ? ['Motif', f.vendeur.motif] : null,
                            f.vendeur.acces_automatique ? ['Accès', 'Automatique (administrateur Zayado)'] : null,
                            ['Produits et services', f.activite.produits],
                            ['Ventes payées', f.activite.ventes],
                        ]} />
                        {actions.vendeur.length ? (
                            <div className="ps-card__footer">
                                <Space wrap>
                                    {actions.vendeur.map((d) => (
                                        <Button key={d} type={DECISIONS[d][2] === 'primary' ? 'primary' : 'default'} danger={DECISIONS[d][2] === 'danger'}
                                            onClick={() => decision(d)} loading={envoi === `v-${d}`} data-testid={`vendeur-${d}`}>
                                            {DECISIONS[d][0]}
                                        </Button>
                                    ))}
                                </Space>
                            </div>
                        ) : null}
                        {boutiques.donnees?.items?.length ? (
                            <Table size="small" rowKey="id" pagination={false} style={{ marginTop: 16 }} dataSource={boutiques.donnees.items}
                                columns={[
                                    { title: 'Boutique', dataIndex: 'nom', render: (n, b) => <Link href={`/espace-admin/boutiques/${b.id}`}>{n}</Link> },
                                    { title: 'Statut', dataIndex: 'statut', render: (s) => <Badge statut={s} /> },
                                    { title: 'Principale', dataIndex: 'principale', render: (x) => (x ? 'Oui' : '') },
                                ]} />
                        ) : null}
                    </Carte>
                    <Carte titre="Administrateur de la Marketplace" testid="carte-admin"
                        actions={actions.admin.action ? (
                            <Button danger={actions.admin.action === 'retirer'} onClick={() => admin(actions.admin.action === 'accorder')} loading={envoi === 'admin'}
                                data-testid={`admin-${actions.admin.action}`}>
                                {actions.admin.action === 'accorder' ? 'Accorder le rôle' : 'Retirer le rôle'}
                            </Button>
                        ) : null}>
                        <Fiche lignes={[
                            ['Rôle', p.admin ? <Badge libelle="Administrateur Marketplace" ton="or" /> : 'Non'],
                            p.admin ? ['Accordé le', `${date(f.admin.accorde_le)} · ${f.admin.accorde_par || ''}`] : null,
                            !actions.admin.action && actions.admin.raison ? ['À savoir', actions.admin.raison] : null,
                        ]} />
                    </Carte>
                </Col>
                <Col xs={24} xl={10}>
                    <Carte titre="Historique des actions" testid="carte-journal">
                        <Journal items={f.journal} />
                    </Carte>
                </Col>
            </Row>
        </div>
    );
}
