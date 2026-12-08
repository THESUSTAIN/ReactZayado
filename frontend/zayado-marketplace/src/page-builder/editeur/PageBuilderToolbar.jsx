'use client';
/**
 * Barre supérieure : logo Zayado (logos), paramètres du site, page éditée (sélecteur), template, annuler / rétablir,
 * appareil et aperçus, historique, état de publication, enregistrer le brouillon, publier, paramètres de la page.
 */
import React from 'react';
import Link from 'next/link';
import { Button, Dropdown, Select, Space, Tag, Tooltip } from 'antd';
import { LOGO_DEFAUT } from '../rendu/Site';
import { templateParId } from '../templates';
import ResponsivePreview from './ResponsivePreview';
import { STATUTS } from './PublishManager';

function etatEnregistrement({ enCours, modifie, info }) {
    if (enCours) return 'Enregistrement…';
    if (modifie) return 'Modifications non enregistrées';
    if (info.maj_le) return `Enregistré à ${new Date(info.maj_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    return 'Nouvelle mise en page';
}

export default function PageBuilderToolbar({
    info, pages, changerPage, site, ed, modifie, enCours, ouvrir, enregistrer, apercu, setApercu, pleinEcran, setPleinEcran, archiver,
}) {
    const statut = STATUTS[info.statut] || STATUTS.brouillon;
    const tpl = info.template_id ? templateParId(info.template_id) : null;
    const options = pages ? [
        { label: 'Vitrine', options: pages.vitrine.map((v) => ({ value: `vitrine:${v.id}`, label: `${v.titre}${v.builder_publie ? ' ●' : ''}` })) },
        { label: 'Pages', options: pages.pages.map((p) => ({ value: `page:${p.id}`, label: `${p.systeme ? '🔒 ' : ''}${p.titre}${p.builder_publie ? ' ●' : ''}` })) },
    ] : [];
    return (
        <header className="zbe-barre-haut" data-testid="zbe-barre-haut">
            <div className="zbe-barre-haut__gauche">
                <Tooltip title="Logos Zayado (App et Marketplace)">
                    <button type="button" className="zbe-logo" onClick={() => ouvrir('logo')} data-testid="zbe-logo">
                        <img src={site?.logo_marketplace || LOGO_DEFAUT} alt="Zayado" />
                    </button>
                </Tooltip>
                <Tooltip title="Paramètres du site (en-tête, pied de page, réseaux)">
                    <button type="button" className="zbe-bouton-icone" onClick={() => ouvrir('site')} data-testid="zbe-ouvrir-site"><i className="icon-cog" /></button>
                </Tooltip>
                <Select className="zbe-selecteur-page" size="small" showSearch optionFilterProp="label" value={info.cle?.startsWith('template:') ? undefined : info.cle}
                    placeholder={info.nom} options={options} onChange={changerPage} popupMatchSelectWidth={320} data-testid="zbe-selecteur-page" />
                <Tooltip title="Templates">
                    <Button size="small" onClick={() => ouvrir('templates')} data-testid="zbe-ouvrir-templates" icon={<i className="icon-layers" />}>
                        {tpl ? tpl.nom : 'Templates'}
                    </Button>
                </Tooltip>
            </div>
            <div className="zbe-barre-haut__centre">
                <Tooltip title="Annuler (Ctrl+Z)">
                    <button type="button" className="zbe-bouton-icone" disabled={!ed.peutAnnuler} onClick={ed.annuler} data-testid="zbe-annuler"><i className="icon-undo" /></button>
                </Tooltip>
                <Tooltip title="Rétablir (Ctrl+Y)">
                    <button type="button" className="zbe-bouton-icone" disabled={!ed.peutRetablir} onClick={ed.retablir} data-testid="zbe-retablir"><i className="icon-redo" /></button>
                </Tooltip>
                <ResponsivePreview appareil={ed.appareil} setAppareil={ed.setAppareil} apercu={apercu} setApercu={setApercu} pleinEcran={pleinEcran} setPleinEcran={setPleinEcran}
                    info={info} avantApercu={() => (modifie ? enregistrer({ silencieux: true }) : null)} />
                <Tooltip title="Historique des versions">
                    <button type="button" className="zbe-bouton-icone" onClick={() => ouvrir('historique')} data-testid="zbe-ouvrir-historique"><i className="icon-history" /></button>
                </Tooltip>
            </div>
            <div className="zbe-barre-haut__droite">
                <span className="zbe-etat" data-testid="zbe-etat">
                    <Tag color={statut.couleur} data-testid="zbe-statut">{statut.libelle}</Tag>
                    <small>{etatEnregistrement({ enCours, modifie, info })}</small>
                </span>
                <Button size="small" onClick={() => enregistrer({})} disabled={!modifie || enCours} data-testid="zbe-enregistrer" icon={<i className="icon-floppy-disk" />}>
                    Enregistrer le brouillon
                </Button>
                <Space.Compact size="small">
                <Button size="small" type="primary" onClick={() => ouvrir('publier')} data-testid="zbe-publier" icon={<i className="icon-cloud-upload" />}>Publier</Button>
                <Dropdown trigger={['click']}
                    menu={{
                        items: [
                            { key: 'page', label: 'Paramètres de la page', icon: <i className="icon-cog" /> },
                            { key: 'archiver', label: 'Archiver (revenir au rendu d’origine)', icon: <i className="icon-archive" />, disabled: !info.existe || info.statut === 'archive' || info.type === 'template' },
                            { type: 'divider' },
                            { key: 'quitter', label: <Link href="/espace-admin/page-builder">Quitter l’éditeur</Link>, icon: <i className="icon-exit-up" /> },
                        ],
                        onClick: ({ key }) => {
                            if (key === 'page') ed.selectionner(null);
                            if (key === 'archiver') archiver();
                        },
                    }}>
                    <Button size="small" type="primary" icon={<i className="icon-chevron-down" />} aria-label="Plus d’actions" data-testid="zbe-plus" />
                </Dropdown>
                </Space.Compact>
            </div>
        </header>
    );
}
