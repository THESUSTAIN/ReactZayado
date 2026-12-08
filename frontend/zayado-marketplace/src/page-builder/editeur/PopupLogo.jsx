'use client';
/**
 * Fenêtre « Logos » (logo Zayado de la barre d'outils) : logo de la Marketplace (Paramètres du site, brouillon puis
 * publication) et logo de Zayado App (identité commune, PUT /api/admin/marque — réservé aux administrateurs centraux).
 */
import React, { useEffect, useState } from 'react';
import { Alert, Button, Modal, message } from 'antd';
import http from '~/services/httpService';
import { call } from '~/espace-pro/lib/api';
import { ChampImage } from '~/espace-pro/admin/cms/outils';
import { LOGO_DEFAUT } from '../rendu/Site';

export default function PopupLogo({ ouvert, fermer, site, majSite }) {
    const [app, setApp] = useState('');
    const [appInitial, setAppInitial] = useState('');
    const [envoi, setEnvoi] = useState(false);
    useEffect(() => {
        if (!ouvert) return;
        http.get('/marque').then((r) => {
            setApp(r.data.logo_app_url || '');
            setAppInitial(r.data.logo_app_url || '');
        }).catch(() => null);
    }, [ouvert]);
    const enregistrerApp = async () => {
        setEnvoi(true);
        try {
            await call('/admin/marque', 'PUT', { logo_app_url: app });
            setAppInitial(app);
            message.success('Logo de Zayado App enregistré (appliqué immédiatement à l’App et aux e-mails).');
        } catch (e) {
            message.error(e.status === 403 ? 'Le logo de Zayado App est réservé aux administrateurs centraux de Zayado.' : e.message);
        } finally {
            setEnvoi(false);
        }
    };
    return (
        <Modal open={ouvert} onCancel={fermer} footer={<Button onClick={fermer}>Fermer</Button>} title="Logos Zayado" width={560} destroyOnHidden>
            <div className="zbe-logos" data-testid="zbe-popup-logo">
                <section>
                    <h5>Logo de la Marketplace</h5>
                    <div className="zbe-logos__apercu"><img src={site?.logo_marketplace || LOGO_DEFAUT} alt="Logo Marketplace" /></div>
                    <ChampImage value={site?.logo_marketplace || ''} onChange={(v) => majSite({ ...(site || {}), logo_marketplace: v })} testid="zbe-logo-marketplace" />
                    <small className="zbe-note">Visible sur la vitrine après « Publier les paramètres » (Paramètres du site). Vide : logo d’origine.</small>
                </section>
                <section>
                    <h5>Logo de Zayado App</h5>
                    <div className="zbe-logos__apercu">{app ? <img src={app} alt="Logo App" /> : <span className="zbe-note">Logo d’origine de l’App</span>}</div>
                    <ChampImage value={app} onChange={setApp} testid="zbe-logo-app" />
                    <Alert type="info" showIcon title="Identité commune" description="Ce logo est celui de Zayado App et des e-mails : il change dès l’enregistrement, sans brouillon." style={{ margin: '8px 0' }} />
                    <Button type="primary" onClick={enregistrerApp} loading={envoi} disabled={app === appInitial}>Enregistrer le logo de l’App</Button>
                </section>
            </div>
        </Modal>
    );
}
