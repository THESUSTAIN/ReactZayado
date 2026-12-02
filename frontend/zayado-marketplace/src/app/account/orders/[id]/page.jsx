'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Spin } from 'antd';
import BreadCrumb from '~/components/elements/BreadCrumb';
import PageContainer from '~/components/layouts/PageContainer';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import EspaceCompte from '~/zayado/EspaceCompte';
import DetailCommande from '~/zayado/DetailCommande';
import { maCommande } from '~/zayado/commandes';

function Contenu() {
    const { id } = useParams();
    const [commande, setCommande] = useState(null);
    const [erreur, setErreur] = useState('');
    useEffect(() => {
        maCommande(id)
            .then(setCommande)
            .catch((e) => setErreur(e?.response?.status === 404 ? 'Commande introuvable.' : 'Cette commande ne peut pas être affichée pour le moment.'));
    }, [id]);
    return (
        <EspaceCompte>
            <p>
                <Link href="/account/orders">← Mes commandes</Link>
            </p>
            {erreur ? <Alert type="error" showIcon message={erreur} /> : commande ? <DetailCommande commande={commande} /> : <div className="text-center py-5"><Spin /></div>}
        </EspaceCompte>
    );
}

export default function Page() {
    return (
        <PageContainer footer={<FooterDefault />}>
            <div className="ps-page--simple">
                <BreadCrumb breacrumb={[{ text: 'Accueil', url: '/' }, { text: 'Mes commandes', url: '/account/orders' }, { text: 'Détail' }]} />
                <Contenu />
            </div>
        </PageContainer>
    );
}
