'use client';
/**
 * Historique des versions : sauvegardes automatiques, enregistrements, publications (jamais effacées), restaurations.
 * « Comparer » montre les éléments ajoutés, retirés et modifiés entre une version et le brouillon en cours ;
 * « Restaurer » remet la version dans le BROUILLON (la version publiée ne change qu'à la prochaine publication).
 */
import React, { useEffect, useState } from 'react';
import { Button, Drawer, Empty, Modal, Popconfirm, Spin, Tag, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { date } from '~/espace-pro/admin/commun';
import { parcourir } from '../noyau/arbre';
import { nomNoeud } from './BuilderWidget';
import TemplatePreview from './TemplatePreview';

const TYPES = { auto: ['Automatique', 'default'], sauvegarde: ['Enregistrement', 'blue'], publication: ['Publication', 'green'], restauration: ['Restauration', 'orange'] };

/** Différences entre deux documents (par identifiant d'élément). */
export function comparer(avant, apres) {
    const carte = (d) => {
        const m = new Map();
        if (d) parcourir(d, (n, parent, index) => m.set(n.id, { n, parent: parent?.id || 'racine', index }));
        return m;
    };
    const a = carte(avant);
    const b = carte(apres);
    const ajoutes = [...b.values()].filter((x) => !a.has(x.n.id)).map((x) => x.n);
    const retires = [...a.values()].filter((x) => !b.has(x.n.id)).map((x) => x.n);
    const modifies = [];
    const deplaces = [];
    b.forEach((x, id) => {
        const y = a.get(id);
        if (!y) return;
        if (JSON.stringify(y.n.settings || {}) !== JSON.stringify(x.n.settings || {})) modifies.push(x.n);
        if (y.parent !== x.parent || y.index !== x.index) deplaces.push(x.n);
    });
    const reglagesPage = JSON.stringify(avant?.settings || {}) !== JSON.stringify(apres?.settings || {});
    return { ajoutes, retires, modifies, deplaces, reglagesPage };
}

function Differences({ diff }) {
    const ligne = (titre, liste, couleur) => (liste.length ? (
        <div className="zbe-diff__ligne"><Tag color={couleur}>{titre} ({liste.length})</Tag> {liste.slice(0, 30).map((n) => <span key={n.id} className="zbe-diff__el">{nomNoeud(n)}</span>)}</div>
    ) : null);
    const vide = !diff.ajoutes.length && !diff.retires.length && !diff.modifies.length && !diff.deplaces.length && !diff.reglagesPage;
    return (
        <div className="zbe-diff" data-testid="zbe-diff">
            {vide ? <p>Aucune différence avec le brouillon en cours.</p> : null}
            {ligne('Ajoutés depuis', diff.ajoutes, 'green')}
            {ligne('Retirés depuis', diff.retires, 'red')}
            {ligne('Réglages modifiés', diff.modifies, 'blue')}
            {ligne('Déplacés', diff.deplaces, 'orange')}
            {diff.reglagesPage ? <div className="zbe-diff__ligne"><Tag color="purple">Paramètres de la page modifiés</Tag></div> : null}
        </div>
    );
}

export default function PageHistory({ ouvert, fermer, cle, docActuel, surRestauration, contexte }) {
    const [items, setItems] = useState(null);
    const [vue, setVue] = useState(null);
    useEffect(() => {
        if (!ouvert) return;
        setItems(null);
        call(`/admin/marketplace/builder/documents/${encodeURIComponent(cle)}/versions`).then((r) => setItems(r.items)).catch((e) => {
            message.error(e.message);
            setItems([]);
        });
    }, [ouvert, cle]);
    const voir = async (v) => {
        try {
            const r = await call(`/admin/marketplace/builder/versions/${v.id}`);
            setVue({ ...v, donnees: r.donnees });
        } catch (e) {
            message.error(e.message);
        }
    };
    const restaurer = async (v) => {
        try {
            const d = await call(`/admin/marketplace/builder/documents/${encodeURIComponent(cle)}/versions/${v.id}/restaurer`, 'POST');
            message.success(`Version ${v.numero} restaurée dans le brouillon.`);
            setVue(null);
            surRestauration(d);
            fermer();
        } catch (e) {
            message.error(e.message);
        }
    };
    return (
        <>
        <Drawer rootClassName="zbe-drawer" open={ouvert} onClose={fermer} title="Historique des versions" size={420} destroyOnHidden>
            {items === null ? <Spin /> : items.length ? (
                <ul className="zbe-historique" data-testid="zbe-historique">
                    {items.map((v) => (
                        <li key={v.id} data-testid={`zbe-version-${v.numero}`}>
                            <div>
                                <strong>Version {v.numero}</strong> <Tag color={TYPES[v.type]?.[1]}>{TYPES[v.type]?.[0] || v.type}</Tag>
                                <small>{date(v.le, true)}{v.auteur ? ` · ${v.auteur}` : ''}</small>
                                <small>{v.note} · {v.sections} section(s), {v.widgets} widget(s)</small>
                            </div>
                            <div className="zbe-historique__actions">
                                <Button size="small" onClick={() => voir(v)} data-testid={`zbe-version-voir-${v.numero}`}>Comparer</Button>
                                <Popconfirm title={`Restaurer la version ${v.numero} dans le brouillon ?`} description="La version publiée ne change pas." onConfirm={() => restaurer(v)} okText="Restaurer" cancelText="Annuler">
                                    <Button size="small" data-testid={`zbe-version-restaurer-${v.numero}`}>Restaurer</Button>
                                </Popconfirm>
                            </div>
                        </li>
                    ))}
                </ul>
            ) : <Empty description="Aucune version : enregistrez la page pour commencer l’historique." />}
        </Drawer>
            <Modal open={!!vue} zIndex={1100} onCancel={() => setVue(null)} width="92vw" destroyOnHidden title={vue ? `Version ${vue.numero} — ${vue.note}` : ''}
                footer={vue ? [
                    <Button key="f" onClick={() => setVue(null)}>Fermer</Button>,
                    <Button key="r" type="primary" onClick={() => restaurer(vue)}>Restaurer cette version</Button>,
                ] : null}>
                {vue ? (
                    <>
                        <Differences diff={comparer(vue.donnees, docActuel)} />
                        <div className="zbe-comparaison">
                            <div><h5>Version {vue.numero}</h5><TemplatePreview doc={vue.donnees} contexte={contexte} /></div>
                            <div><h5>Brouillon en cours</h5><TemplatePreview doc={docActuel} contexte={contexte} /></div>
                        </div>
                    </>
                ) : null}
            </Modal>
        </>
    );
}
