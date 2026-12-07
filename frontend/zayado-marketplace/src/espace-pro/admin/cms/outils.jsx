'use client';
/**
 * Briques du CMS de /espace-admin : champ image (adresse ou envoi via POST /vendeur/images), éditeur de contenu avec
 * aperçu (même rendu que la vitrine), liste des versions avec restauration, conversions de dates.
 */
import React, { useRef, useState } from 'react';
import { Button, Input, Popconfirm, Segmented, message } from 'antd';
import { call } from '~/espace-pro/lib/api';
import ContenuCms, { AIDE_BALISAGE } from '~/zayado/ContenuCms';
import { date } from '../commun';

export const OPTIONS_STATUT = [
    { value: 'brouillon', label: 'Brouillon' },
    { value: 'publie', label: 'Publié' },
    { value: 'archive', label: 'Archivé' },
];

/** ISO → valeur d'un <input type="datetime-local"> (heure locale), et l'inverse. */
export function versLocal(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const versIso = (local) => (local ? new Date(local).toISOString() : null);

const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];

/** Champ contrôlé (value / onChange) : adresse d'image, envoi d'un fichier JPG/PNG/WebP de 5 Mo au plus, vignette. */
export function ChampImage({ id, value, onChange, testid = 'champ-image', placeholder = 'https://… ou envoyez une image' }) {
    const fichier = useRef(null);
    const [envoi, setEnvoi] = useState(false);
    const choisir = (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        if (!TYPES_IMAGE.includes(f.type)) return message.error('Format accepté : JPG, PNG ou WebP.');
        if (f.size > 5 * 1024 * 1024) return message.error('Image trop lourde (5 Mo maximum).');
        const lecteur = new FileReader();
        lecteur.onload = async () => {
            setEnvoi(true);
            try {
                const r = await call('/vendeur/images', 'POST', { data: lecteur.result, mime: f.type });
                onChange?.(r.url);
                message.success('Image envoyée.');
            } catch (err) {
                message.error(err.message);
            } finally {
                setEnvoi(false);
            }
        };
        lecteur.readAsDataURL(f);
    };
    return (
        <div className="zy-cms-image" data-testid={testid}>
            {value ? <img src={value} alt="" className="zy-cms-image__apercu" /> : null}
            <div className="zy-cms-image__champs">
                <Input id={id} value={value || ''} onChange={(e) => onChange?.(e.target.value)} placeholder={placeholder} allowClear />
                <Button onClick={() => fichier.current?.click()} loading={envoi} icon={<i className="icon-upload" />}>
                    Envoyer
                </Button>
                <input ref={fichier} type="file" accept={TYPES_IMAGE.join(',')} hidden onChange={choisir} />
            </div>
        </div>
    );
}

/** Zone de rédaction (contrôlée) avec onglet Aperçu rendu comme sur la vitrine. */
export function EditeurContenu({ id, value, onChange, lignes = 16, desactive, testid = 'editeur-contenu' }) {
    const [vue, setVue] = useState('ecrire');
    return (
        <div className="zy-cms-editeur" data-testid={testid}>
            <Segmented
                size="small"
                value={vue}
                onChange={setVue}
                options={[
                    { value: 'ecrire', label: 'Rédiger' },
                    { value: 'apercu', label: 'Aperçu' },
                ]}
                data-testid={`${testid}-vue`}
            />
            {vue === 'ecrire' ? (
                <>
                    <Input.TextArea id={id} rows={lignes} value={value || ''} onChange={(e) => onChange?.(e.target.value)} disabled={desactive} data-testid={`${testid}-texte`} />
                    <small className="zy-cms-aide">{AIDE_BALISAGE}</small>
                </>
            ) : (
                <div className="zy-cms-apercu" data-testid={`${testid}-apercu`}>
                    {(value || '').trim() ? <ContenuCms texte={value} /> : <p className="zy-admin-vide">Rien à afficher.</p>}
                </div>
            )}
        </div>
    );
}

/** Historique des versions : chaque enregistrement en crée une ; « Restaurer » remet son contenu (et crée une version). */
export function Versions({ items, chemin, surRestauration }) {
    const [envoi, setEnvoi] = useState('');
    if (!items?.length) return <p className="zy-admin-vide">Aucune version.</p>;
    const restaurer = async (v) => {
        setEnvoi(v.id);
        try {
            const r = await call(`${chemin}/versions/${v.id}/restaurer`, 'POST');
            message.success(`Version ${v.numero} restaurée.`);
            surRestauration?.(r);
        } catch (e) {
            message.error(e.message);
        } finally {
            setEnvoi('');
        }
    };
    return (
        <ul className="zy-admin-journal" data-testid="liste-versions">
            {items.map((v, i) => (
                <li key={v.id} className="zy-cms-version">
                    <div>
                        <strong>Version {v.numero}</strong> <span>· {v.note || 'Enregistrement'}</span>
                        {i === 0 ? <span className="zy-statut success" style={{ marginLeft: 8 }}>Actuelle</span> : null}
                        <small>
                            {date(v.le, true)}
                            {v.auteur ? ` · ${v.auteur}` : ''}
                            {v.titre ? ` · « ${v.titre} »` : ''}
                        </small>
                    </div>
                    {i > 0 ? (
                        <Popconfirm title={`Restaurer la version ${v.numero} ?`} description="Le contenu actuel reste dans l'historique." okText="Restaurer" cancelText="Annuler" onConfirm={() => restaurer(v)}>
                            <Button size="small" loading={envoi === v.id} data-testid={`restaurer-${v.numero}`}>
                                Restaurer
                            </Button>
                        </Popconfirm>
                    ) : null}
                </li>
            ))}
        </ul>
    );
}

/** Exécute un appel d'API avec message de succès / d'erreur ; renvoie la réponse ou null. */
export async function agir(promesse, succes) {
    try {
        const r = await promesse;
        if (succes) message.success(succes);
        return r;
    } catch (e) {
        message.error(e.message);
        return null;
    }
}
