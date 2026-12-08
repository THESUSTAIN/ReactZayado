'use client';
/**
 * Bibliothèque de templates (Martfury) : catégories, recherche, aperçu, application à la page (remplace le brouillon,
 * annulable), configuration personnalisée d'un template (enregistrée à part : l'original ne change jamais).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Button, Empty, Input, Modal, Popconfirm, Segmented, Tag, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { CATEGORIES_TEMPLATES, TEMPLATES, adapter, templatesPour } from '../templates';
import TemplatePreview, { Schema } from './TemplatePreview';

export default function TemplateLibrary({ ouvert, fermer, info, docActuel, appliquer, contexte }) {
    const [categorie, setCategorie] = useState('conseilles');
    const [q, setQ] = useState('');
    const [perso, setPerso] = useState({});
    const [apercu, setApercu] = useState(null);
    const conseilles = useMemo(() => templatesPour(info.cle, info.page), [info.cle, info.page]);

    const charger = () => call('/admin/marketplace/builder/templates').then((r) => setPerso(Object.fromEntries(r.items.map((x) => [x.id, x])))).catch(() => null);
    useEffect(() => {
        if (ouvert) charger();
    }, [ouvert]);

    const liste = (categorie === 'conseilles' ? conseilles : TEMPLATES.filter((t) => t.categorie === categorie))
        .filter((t) => !q || `${t.nom} ${t.description}`.toLowerCase().includes(q.toLowerCase()));

    const documentDe = (t, version) => (version === 'perso' && perso[t.id] ? perso[t.id].contenu : t.construire());
    const utiliser = (t, version) => {
        const d = adapter(JSON.parse(JSON.stringify(documentDe(t, version))), info.exigences, info.cle);
        const reponse = () => {
            appliquer(d, t.id);
            setApercu(null);
            fermer();
            message.success(`Template « ${t.nom} » appliqué au brouillon. Annuler (Ctrl+Z) revient à la page précédente.`);
        };
        if ((docActuel.sections || []).length) {
            Modal.confirm({
                title: `Appliquer « ${t.nom} » ?`,
                content: 'Le brouillon actuel est remplacé par le template (vous pouvez annuler, et l’historique garde les versions enregistrées). La version publiée ne change pas.',
                okText: 'Appliquer', cancelText: 'Annuler', onOk: reponse,
            });
        } else reponse();
    };
    const enregistrerPerso = async (t) => {
        try {
            await call(`/admin/marketplace/builder/templates/${t.id}`, 'PUT', { nom: t.nom, contenu: docActuel });
            message.success(`La page actuelle devient la configuration personnalisée de « ${t.nom} ». L’original reste disponible.`);
            charger();
        } catch (e) {
            message.error(e.message);
        }
    };
    const reinitialiser = async (t) => {
        try {
            await call(`/admin/marketplace/builder/templates/${t.id}`, 'DELETE');
            message.success('Configuration personnalisée supprimée : le template revient à l’original.');
            charger();
        } catch (e) {
            message.error(e.message);
        }
    };

    return (
        <Modal open={ouvert} onCancel={fermer} footer={null} width={1100} title="Templates" className="zbe-modal-templates" destroyOnHidden>
            <div className="zbe-templates" data-testid="zbe-templates">
                <aside>
                    <Input allowClear placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} prefix={<i className="icon-magnifier" />} />
                    <ul>
                        <li className={categorie === 'conseilles' ? 'actif' : ''} onClick={() => setCategorie('conseilles')}>Pour cette page <small>{conseilles.length}</small></li>
                        {CATEGORIES_TEMPLATES.filter((c) => c.id !== 'entete-pied').map((c) => (
                            <li key={c.id} className={categorie === c.id ? 'actif' : ''} onClick={() => setCategorie(c.id)} data-testid={`zbe-tpl-cat-${c.id}`}>
                                {c.nom} <small>{TEMPLATES.filter((t) => t.categorie === c.id).length}</small>
                            </li>
                        ))}
                    </ul>
                    <p className="zbe-note">En-têtes et pieds de page : Paramètres du site.</p>
                </aside>
                <div className="zbe-templates__grille">
                    {liste.length ? liste.map((t) => (
                        <article key={t.id} className={`zbe-template${info.templateId === t.id ? ' zbe-template--actuel' : ''}`} data-testid={`zbe-tpl-${t.id}`}>
                            <div className="zbe-template__vignette" onClick={() => setApercu({ t, version: perso[t.id] ? 'perso' : 'original' })}>
                                <Schema doc={documentDe(t, perso[t.id] ? 'perso' : 'original')} />
                            </div>
                            <h5>{t.nom} {perso[t.id] ? <Tag color="blue">Personnalisé</Tag> : null} {info.templateId === t.id ? <Tag>Actuel</Tag> : null}</h5>
                            <p>{t.description}</p>
                            <div className="zbe-template__actions">
                                <Button size="small" onClick={() => setApercu({ t, version: perso[t.id] ? 'perso' : 'original' })} data-testid={`zbe-tpl-apercu-${t.id}`}>Aperçu</Button>
                                <Button size="small" type="primary" onClick={() => utiliser(t, perso[t.id] ? 'perso' : 'original')} data-testid={`zbe-tpl-utiliser-${t.id}`}>Utiliser</Button>
                            </div>
                        </article>
                    )) : <Empty description="Aucun template." />}
                </div>
            </div>
            <Modal open={!!apercu} zIndex={1200} onCancel={() => setApercu(null)} width="92vw" title={apercu ? `Aperçu : ${apercu.t.nom}` : ''} destroyOnHidden
                footer={apercu ? (
                    <div className="zbe-apercu-pied">
                        <small>Original Martfury : templates/martfury/{apercu.t.original}</small>
                        {perso[apercu.t.id] ? (
                            <Segmented size="small" value={apercu.version} onChange={(v) => setApercu({ ...apercu, version: v })}
                                options={[{ value: 'original', label: 'Original' }, { value: 'perso', label: 'Configuration personnalisée' }]} />
                        ) : null}
                        <Popconfirm title="Enregistrer la page en cours comme configuration personnalisée de ce template ?" onConfirm={() => enregistrerPerso(apercu.t)} okText="Enregistrer" cancelText="Annuler">
                            <Button size="small">Personnaliser avec la page actuelle</Button>
                        </Popconfirm>
                        {perso[apercu.t.id] ? (
                            <Popconfirm title="Revenir au template original ?" onConfirm={() => reinitialiser(apercu.t)} okText="Réinitialiser" cancelText="Annuler">
                                <Button size="small" danger>Réinitialiser</Button>
                            </Popconfirm>
                        ) : null}
                        <Button type="primary" onClick={() => utiliser(apercu.t, apercu.version)} data-testid="zbe-tpl-apercu-utiliser">Utiliser ce template</Button>
                    </div>
                ) : null}>
                {apercu ? <TemplatePreview doc={adapter(documentDe(apercu.t, apercu.version), info.exigences, info.cle)} contexte={contexte} /> : null}
            </Modal>
        </Modal>
    );
}
