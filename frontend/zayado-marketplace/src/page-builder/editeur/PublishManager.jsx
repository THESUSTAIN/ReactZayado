'use client';
/**
 * Publication : confirmation (contrôles avant publication), enregistrement du brouillon si besoin, publication
 * (nouvelle version, jamais effacée), puis invalidation du cache de la vitrine. Archiver : la vitrine reprend son
 * rendu d'origine, rien n'est supprimé.
 */
import React, { useState } from 'react';
import { Alert, Input, Modal, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import { compterTypes, parcourir } from '../noyau/arbre';
import { erreursNoeud } from '../registre';
import { nomNoeud } from './BuilderWidget';

export const STATUTS = {
    brouillon: { libelle: 'Brouillon', couleur: 'default' },
    modification: { libelle: 'En cours de modification', couleur: 'orange' },
    publie: { libelle: 'Publié', couleur: 'green' },
    archive: { libelle: 'Archivé', couleur: 'default' },
};

export async function revalider() {
    try {
        await call('/builder/revalider', 'POST', {});
    } catch {
        /* le cache de la vitrine expire de lui-même en 60 s */
    }
}

/** Contrôles avant publication : erreurs bloquantes et avertissements. */
export function controler(doc, exigences = {}) {
    const erreurs = [];
    const avertissements = [];
    parcourir(doc, (n) => {
        erreursNoeud(n).forEach((e) => erreurs.push(`${nomNoeud(n)} : ${e}`));
        if ((n.type === 'image' || n.type === 'banniere') && n.settings?.contenu?.image && !n.settings?.contenu?.alt && n.type === 'image') {
            avertissements.push('Une image n’a pas de texte alternatif (accessibilité, référencement).');
        }
    });
    Object.entries(exigences).forEach(([type, nb]) => {
        if (compterTypes(doc, type) !== nb) erreurs.push(type === 'systeme-module' ? 'Le module métier de la page doit être présent une fois.' : 'Le contenu de la page (Pages) doit être présent une fois.');
    });
    if (!(doc.sections || []).length) avertissements.push('La page est vide : publiée ainsi, la vitrine afficherait une page sans contenu. Archivez plutôt pour revenir au rendu d’origine.');
    let h1 = 0;
    parcourir(doc, (n) => {
        if (n.type === 'titre' && n.settings?.contenu?.balise === 'h1') h1 += 1;
    });
    if (h1 > 1) avertissements.push(`${h1} titres H1 sur la page : un seul est conseillé pour le référencement.`);
    return { erreurs, avertissements: [...new Set(avertissements)] };
}

export default function PublishManager({ ouvert, fermer, info, doc, enregistrer, surPublication }) {
    const [note, setNote] = useState('');
    const [envoi, setEnvoi] = useState(false);
    const { erreurs, avertissements } = controler(doc, info.exigences);
    const publier = async () => {
        setEnvoi(true);
        try {
            const enr = await enregistrer({ silencieux: true });
            if (!enr) return;
            const d = await call(`/admin/marketplace/builder/documents/${encodeURIComponent(info.cle)}/publier`, 'POST', { revision: enr.revision, note: note.trim() });
            await revalider();
            message.success('Page publiée : la nouvelle version est en ligne.');
            setNote('');
            surPublication(d);
            fermer();
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi(false);
        }
    };
    return (
        <Modal open={ouvert} onCancel={fermer} title={`Publier « ${info.nom} » ?`} okText="Publier maintenant" cancelText="Annuler"
            onOk={publier} confirmLoading={envoi} okButtonProps={{ disabled: !!erreurs.length, 'data-testid': 'zbe-confirmer-publication' }} destroyOnHidden>
            <p>
                La version publiée remplace celle que voient les visiteurs{info.adresse ? <> sur <strong>{info.adresse}</strong></> : null}.
                Une nouvelle version est ajoutée à l’historique : vous pourrez toujours revenir en arrière.
            </p>
            {info.publie ? <p className="zbe-note">Dernière publication : {info.publie_le ? new Date(info.publie_le).toLocaleString('fr-FR') : '—'}{info.publie_par ? ` par ${info.publie_par}` : ''}.</p> : null}
            {erreurs.length ? <Alert type="error" showIcon title="À corriger avant de publier" description={<ul>{erreurs.map((e) => <li key={e}>{e}</li>)}</ul>} /> : null}
            {avertissements.length ? <Alert type="warning" showIcon title="À vérifier" description={<ul>{avertissements.map((e) => <li key={e}>{e}</li>)}</ul>} style={{ marginTop: 10 }} /> : null}
            <Input style={{ marginTop: 12 }} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note de version (facultatif) : ex. « Nouvelle bannière de rentrée »" />
        </Modal>
    );
}

export function confirmerArchivage(info, surArchive) {
    Modal.confirm({
        title: 'Archiver la mise en page ?',
        content: 'La vitrine reprend son rendu d’origine pour cette page. Le brouillon, les versions et les templates sont conservés : vous pourrez republier à tout moment.',
        okText: 'Archiver', cancelText: 'Annuler', okButtonProps: { danger: true },
        onOk: async () => {
            try {
                const d = await call(`/admin/marketplace/builder/documents/${encodeURIComponent(info.cle)}/archiver`, 'POST');
                await revalider();
                message.success('Mise en page archivée : la vitrine affiche de nouveau le rendu d’origine.');
                surArchive(d);
            } catch (e) {
                message.error(e.message);
            }
        },
    });
}
