'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Empty, Spin } from 'antd';
import EspaceCompte from '~/zayado/EspaceCompte';
import { mesCommandes } from '~/zayado/commandes';
import { prix } from '~/zayado/format';

export default function MesCommandes() {
    const [items, setItems] = useState(null);
    const [erreur, setErreur] = useState(false);
    useEffect(() => {
        mesCommandes().then(setItems).catch(() => setErreur(true));
    }, []);
    let contenu;
    if (erreur) contenu = <Alert type="error" showIcon message="Vos commandes ne peuvent pas être affichées pour le moment." />;
    else if (!items) contenu = <div className="text-center py-5"><Spin /></div>;
    else if (!items.length) contenu = <Empty description="Vous n'avez pas encore passé de commande." />;
    else
        contenu = (
            <div className="table-responsive">
                <table className="table ps-table--zy-commandes">
                    <thead>
                        <tr>
                            <th>Commande</th>
                            <th>Date</th>
                            <th>Articles</th>
                            <th>Total</th>
                            <th>État</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((c) => (
                            <tr key={c.id}>
                                <td>
                                    <Link href={`/account/orders/${c.id}`}>{c.numero}</Link>
                                </td>
                                <td>{new Date(c.creee_le).toLocaleDateString('fr-FR')}</td>
                                <td>{c.lignes.reduce((s, l) => s + l.quantite, 0)}</td>
                                <td>{prix(c.montant)}</td>
                                <td>
                                    <span className={`zy-badge zy-badge--${c.statut}`}>{c.statut_libelle}</span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    return (
        <EspaceCompte>
            <h1 className="zy-titre-page">Mes commandes</h1>
            {contenu}
        </EspaceCompte>
    );
}
