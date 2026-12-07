'use client';
/** Tableau de bord de l'administration Marketplace : indicateurs de GET /api/admin/marketplace/synthese. */
import React from 'react';
import Link from 'next/link';
import { Button, Col, Row, Spin } from 'antd';
import { BoutonEspace } from '~/zayado/acces';
import { Carte, EnTete, euros, useApi } from './commun';

const somme = (o) => Object.values(o || {}).reduce((s, n) => s + (Number(n) || 0), 0);

function Stat({ icone, label, valeur, sous, href, testid, ton = '' }) {
    const contenu = (
        <div className={`ps-block--stat ${ton}`} data-testid={testid}>
            <div className="ps-block__left">
                <span>
                    <i className={icone} />
                </span>
            </div>
            <div className="ps-block__content">
                <p>{label}</p>
                <h4>{valeur}</h4>
                {sous ? <small>{sous}</small> : null}
            </div>
        </div>
    );
    return href ? (
        <Link href={href} style={{ display: 'block', height: '100%' }}>
            {contenu}
        </Link>
    ) : (
        contenu
    );
}

export default function TableauDeBord() {
    const { donnees: s, erreur, recharger } = useApi('/admin/marketplace/synthese');
    return (
        <div data-testid="admin-synthese-page">
            <EnTete titre="Tableau de bord" description="Vue d'ensemble de la Marketplace Zayado">
                <Button onClick={recharger} icon={<i className="icon-sync" />} data-testid="admin-synthese-rafraichir">
                    Actualiser
                </Button>
            </EnTete>
            {s === null ? <Spin /> : null}
            {s === false ? <p className="zy-admin-vide">{erreur || 'Les chiffres ne sont pas disponibles pour le moment.'}</p> : null}
            {s ? (
                <div data-testid="admin-synthese">
                    <Row gutter={[20, 20]} style={{ marginBottom: 24 }}>
                        <Col xs={24} md={12} xl={8}>
                            <Stat testid="admin-kpi-comptes" icone="icon-users2" label="Comptes Marketplace" valeur={s.comptes.total}
                                sous={`${s.comptes.clients} client(s) actif(s) · ${s.comptes.admins} admin(s)`} href="/espace-admin/utilisateurs" />
                        </Col>
                        <Col xs={24} md={12} xl={8}>
                            <Stat testid="admin-kpi-vendeurs" icone="icon-store" label="Vendeurs actifs" valeur={s.vendeurs.actif} ton="or"
                                sous={`${s.vendeurs.demande} demande(s) à traiter · ${s.vendeurs.suspendu + s.vendeurs.revoque} suspendu(s) ou retiré(s)`}
                                href="/espace-admin/utilisateurs?profil=vendeur_demande" />
                        </Col>
                        <Col xs={24} md={12} xl={8}>
                            <Stat testid="admin-kpi-boutiques" icone="icon-store-24" label="Boutiques" valeur={somme(s.boutiques)}
                                sous={`${s.boutiques.active || 0} active(s) · ${s.boutiques.suspendue || 0} suspendue(s)`} href="/espace-admin/boutiques" />
                        </Col>
                        <Col xs={24} md={12} xl={8}>
                            <Stat testid="admin-kpi-offre" icone="icon-database" label="Produits et services en ligne"
                                valeur={(s.offre.produit?.publie || 0) + (s.offre.service?.publie || 0)}
                                sous={`${(s.offre.produit?.en_attente || 0) + (s.offre.service?.en_attente || 0)} fiche(s) en vérification`} />
                        </Col>
                        <Col xs={24} md={12} xl={8}>
                            <Stat testid="admin-kpi-commandes" icone="icon-bag2" label="Commandes payées" valeur={s.commandes.payees} ton="or"
                                sous={`${euros(s.commandes.chiffre_affaires)} encaissés · ${s.commandes.a_preparer} à préparer`} href="/espace-admin/commandes" />
                        </Col>
                        <Col xs={24} md={12} xl={8}>
                            <Stat testid="admin-kpi-rdv" icone="icon-calendar-full" label="Rendez-vous à venir (30 j)" valeur={s.rendez_vous.a_venir_30j}
                                href="/espace-admin/rendez-vous" />
                        </Col>
                    </Row>
                    <Carte titre="Autres réglages">
                        <p>
                            Les catégories, l'option de messagerie des vendeurs, les e-mails et les méthodes de connexion se règlent encore
                            dans Zayado Admin. Le CMS et le constructeur de pages arriveront ici aux prochaines étapes.
                        </p>
                        <BoutonEspace espace="admin" chemin="/?onglet=marketplace" className="ant-btn ant-btn-default" testid="admin-ouvrir-zayado-admin">
                            Ouvrir Zayado Admin
                        </BoutonEspace>
                    </Carte>
                </div>
            ) : null}
        </div>
    );
}
