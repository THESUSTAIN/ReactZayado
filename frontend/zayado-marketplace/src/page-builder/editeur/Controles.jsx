'use client';
/**
 * Champs des panneaux de réglages (Contenu, Style, Avancé). Un contrôle « responsive » édite la valeur de l'appareil
 * affiché (Ordinateur, Tablette, Mobile) : { d, t, m } ; tablette et mobile héritent tant qu'ils ne sont pas réglés.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Button, ColorPicker, Input, InputNumber, Segmented, Select, Slider, Switch, Tooltip } from 'antd';
import http from '~/services/httpService';
import { ChampImage, versIso, versLocal } from '~/espace-pro/admin/cms/outils';
import { estResponsive } from '../noyau/css';
import { ICONES_COURANTES } from '../registre';
import { useCategoriesArticles, useRayons } from '../widgets/donnees';

const ICONES_APPAREIL = { d: 'icon-laptop', t: 'icon-tablet', m: 'icon-smartphone' };
const NOMS_APPAREIL = { d: 'Ordinateur', t: 'Tablette', m: 'Mobile' };

/** Lecture / écriture d'une valeur responsive pour un appareil. */
export function lireValeur(v, responsive, appareil) {
    if (!responsive) return estResponsive(v) ? v.d : v;
    if (!estResponsive(v)) return appareil === 'd' ? v : undefined;
    return v[appareil];
}
export function ecrireValeur(ancienne, nouvelle, responsive, appareil) {
    if (!responsive) return nouvelle;
    const base = estResponsive(ancienne) ? { ...ancienne } : ancienne === undefined || ancienne === '' ? {} : { d: ancienne };
    if (nouvelle === undefined || nouvelle === null || nouvelle === '') delete base[appareil];
    else base[appareil] = nouvelle;
    return Object.keys(base).length ? base : undefined;
}
const herite = (v, appareil) => {
    if (appareil === 'd' || !estResponsive(v)) return undefined;
    return appareil === 'm' ? (v.t ?? v.d) : v.d;
};

function Couleur({ value, onChange }) {
    return (
        <div className="zbe-couleur">
            <ColorPicker size="small" value={value || undefined} allowClear showText format="hex"
                onChangeComplete={(c) => onChange(c.cleared ? undefined : c.toHexString())} onClear={() => onChange(undefined)} />
            <Input size="small" value={value || ''} placeholder="#294174" onChange={(e) => onChange(e.target.value || undefined)} maxLength={30} />
        </div>
    );
}

function Dimensions({ value, onChange }) {
    const v = value && typeof value === 'object' ? value : {};
    const [lie, setLie] = useState(false);
    const maj = (k, x) => {
        if (lie) onChange({ haut: x, droite: x, bas: x, gauche: x });
        else onChange({ ...v, [k]: x });
    };
    return (
        <div className="zbe-dimensions">
            {['haut', 'droite', 'bas', 'gauche'].map((k) => (
                <label key={k}>
                    <InputNumber size="small" value={v[k] ?? null} min={-500} max={1000} onChange={(x) => maj(k, x ?? undefined)} />
                    <small>{k}</small>
                </label>
            ))}
            <Tooltip title={lie ? 'Valeurs liées' : 'Lier les quatre valeurs'}>
                <Button size="small" type={lie ? 'primary' : 'default'} onClick={() => setLie(!lie)} icon={<i className="icon-link" />} />
            </Tooltip>
        </div>
    );
}

function ChoixIcone({ value, onChange }) {
    return (
        <Select size="small" showSearch allowClear value={value || undefined} onChange={(x) => onChange(x || '')} placeholder="Choisir une icône"
            options={ICONES_COURANTES.map((i) => ({ value: i, label: <span><i className={i} /> {i.replace('icon-', '')}</span> }))}
            popupMatchSelectWidth={false} style={{ width: '100%' }} />
    );
}

function ChoixProduits({ value, onChange }) {
    const ids = useMemo(() => (Array.isArray(value) ? value : []), [value]);
    const [q, setQ] = useState('');
    const [options, setOptions] = useState([]);
    const [connus, setConnus] = useState({});
    useEffect(() => {
        let actif = true;
        const t = setTimeout(() => {
            http.get('/catalogue/produits', { params: { q, taille: 20 } }).then(({ data }) => {
                if (!actif) return;
                setOptions(data.items.map((p) => ({ value: p.id, label: `${p.titre} — ${p.boutique?.nom || ''}` })));
                setConnus((c) => ({ ...c, ...Object.fromEntries(data.items.map((p) => [p.id, p.titre])) }));
            }).catch(() => null);
        }, 250);
        return () => {
            actif = false;
            clearTimeout(t);
        };
    }, [q]);
    useEffect(() => {
        const manquants = ids.filter((i) => !connus[i]);
        if (!manquants.length) return;
        http.get('/catalogue/produits', { params: { ids: manquants.join(','), taille: 48 } })
            .then(({ data }) => setConnus((c) => ({ ...c, ...Object.fromEntries(data.items.map((p) => [p.id, p.titre])) })))
            .catch(() => null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ids.join(',')]);
    const opts = useMemo(() => {
        const vus = new Set(options.map((o) => o.value));
        return [...ids.filter((i) => !vus.has(i)).map((i) => ({ value: i, label: connus[i] || i })), ...options];
    }, [options, ids, connus]);
    return (
        <Select mode="multiple" size="small" value={ids} onChange={(x) => onChange(x.slice(0, 24))} filterOption={false} onSearch={setQ} showSearch
            options={opts} placeholder="Rechercher une fiche…" style={{ width: '100%' }} maxTagCount="responsive" />
    );
}

function ChoixRayon({ value, onChange, multiple }) {
    const rayons = useRayons();
    return (
        <Select size="small" mode={multiple ? 'multiple' : undefined} allowClear showSearch loading={rayons === null} value={value || (multiple ? [] : undefined)}
            onChange={(x) => onChange(x ?? (multiple ? [] : ''))} optionFilterProp="label" style={{ width: '100%' }} placeholder="Choisir un rayon"
            options={(rayons || []).map((r) => ({ value: r.slug, label: `${r.parent ? '— ' : ''}${r.nom} (${r.nombre})` }))} />
    );
}

function ChoixBoutique({ value, onChange }) {
    const [items, setItems] = useState(null);
    useEffect(() => {
        http.get('/catalogue/boutiques').then((r) => setItems(r.data.items || [])).catch(() => setItems([]));
    }, []);
    return (
        <Select size="small" allowClear showSearch loading={items === null} value={value || undefined} onChange={(x) => onChange(x || '')}
            optionFilterProp="label" style={{ width: '100%' }} placeholder="Choisir une boutique"
            options={(items || []).map((b) => ({ value: b.slug, label: b.nom }))} />
    );
}

function ChoixCategorieArticle({ value, onChange }) {
    const cats = useCategoriesArticles();
    return (
        <Select size="small" allowClear value={value || undefined} onChange={(x) => onChange(x || '')} style={{ width: '100%' }} placeholder="Toutes les catégories"
            options={cats.map((c) => ({ value: c.slug, label: c.nom }))} />
    );
}

function ListeElements({ controle, value, onChange, appareil }) {
    const items = Array.isArray(value) ? value : [];
    const [ouvert, setOuvert] = useState(null);
    const maj = (i, k, x) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: x } : it)));
    const deplacer = (i, s) => {
        const l = [...items];
        const j = i + s;
        if (j < 0 || j >= l.length) return;
        [l[i], l[j]] = [l[j], l[i]];
        onChange(l);
    };
    return (
        <div className="zbe-liste" data-testid={`zbe-liste-${controle.cle}`}>
            {items.map((it, i) => (
                <div key={i} className={`zbe-liste__element${ouvert === i ? ' zbe-liste__element--ouvert' : ''}`}>
                    <div className="zbe-liste__tete" onClick={() => setOuvert(ouvert === i ? null : i)}>
                        <i className={ouvert === i ? 'icon-chevron-down' : 'icon-chevron-right'} />
                        <span>{controle.titreElement?.(it) || `Élément ${i + 1}`}</span>
                        <span className="zbe-liste__actions" onClick={(e) => e.stopPropagation()}>
                            <button type="button" onClick={() => deplacer(i, -1)} aria-label="Monter"><i className="icon-arrow-up" /></button>
                            <button type="button" onClick={() => deplacer(i, 1)} aria-label="Descendre"><i className="icon-arrow-down" /></button>
                            <button type="button" onClick={() => onChange([...items.slice(0, i + 1), JSON.parse(JSON.stringify(it)), ...items.slice(i + 1)])} aria-label="Dupliquer"><i className="icon-copy" /></button>
                            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Supprimer"><i className="icon-trash2" /></button>
                        </span>
                    </div>
                    {ouvert === i ? (
                        <div className="zbe-liste__corps">
                            {controle.champs.map((c) => (
                                <Controle key={c.cle} controle={c} valeurs={it} appareil={appareil} onChange={(k, x) => maj(i, k, x)} />
                            ))}
                        </div>
                    ) : null}
                </div>
            ))}
            <Button size="small" block icon={<i className="icon-plus" />} onClick={() => { onChange([...items, {}]); setOuvert(items.length); }} disabled={items.length >= 40}>
                Ajouter
            </Button>
        </div>
    );
}

function Champ({ controle: c, value, onChange, appareil, placeholder }) {
    switch (c.type) {
        case 'texte':
            return <Input size="small" value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} maxLength={c.max || 500} />;
        case 'zone':
            return <Input.TextArea value={value ?? ''} onChange={(e) => onChange(e.target.value)} autoSize={{ minRows: c.lignes || 3, maxRows: 16 }} />;
        case 'code':
            return <Input.TextArea className="zbe-code" spellCheck={false} value={value ?? ''} onChange={(e) => onChange(e.target.value)} autoSize={{ minRows: 6, maxRows: 24 }} />;
        case 'nombre':
            return <InputNumber size="small" value={value ?? null} placeholder={placeholder} min={c.min} max={c.max} step={c.pas || 1} onChange={(x) => onChange(x ?? undefined)} style={{ width: '100%' }} />;
        case 'curseur':
            return (
                <div className="zbe-curseur">
                    <Slider min={c.min} max={c.max} step={c.pas || 1} value={value ?? (placeholder !== undefined ? Number(placeholder) : c.defaut ?? c.min)} onChange={onChange} />
                    <InputNumber size="small" min={c.min} max={c.max} step={c.pas || 1} value={value ?? null} placeholder={placeholder} onChange={(x) => onChange(x ?? undefined)} />
                </div>
            );
        case 'choix':
            return <Select size="small" value={value ?? (c.options?.some((o) => o.value === '') ? '' : undefined)} onChange={onChange} options={c.options} style={{ width: '100%' }} popupMatchSelectWidth={false} />;
        case 'boutons':
            return <Segmented size="small" block value={value ?? c.options[0]?.value} onChange={onChange} options={c.options} />;
        case 'alignement':
            return (
                <Segmented size="small" value={value ?? ''} onChange={onChange}
                    options={[
                        { value: '', label: <i className="icon-cross" title="Par défaut" /> },
                        { value: 'left', label: <i className="icon-text-align-left" title="Gauche" /> },
                        { value: 'center', label: <i className="icon-text-align-center" title="Centre" /> },
                        { value: 'right', label: <i className="icon-text-align-right" title="Droite" /> },
                        { value: 'justify', label: <i className="icon-text-align-justify" title="Justifié" /> },
                    ]} />
            );
        case 'interrupteur':
            return <Switch size="small" checked={value ?? c.defaut ?? false} onChange={onChange} />;
        case 'couleur':
            return <Couleur value={value} onChange={onChange} />;
        case 'image':
            return <ChampImage value={value || ''} onChange={(x) => onChange(x)} testid={`zbe-image-${c.cle}`} />;
        case 'lien':
            return <Input size="small" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="/shop, /ma-page ou https://…" maxLength={500} />;
        case 'date':
            return <Input size="small" type="datetime-local" value={versLocal(value)} onChange={(e) => onChange(versIso(e.target.value) || undefined)} />;
        case 'icone':
            return <ChoixIcone value={value} onChange={onChange} />;
        case 'dimensions':
            return <Dimensions value={value} onChange={onChange} />;
        case 'liste':
            return <ListeElements controle={c} value={value} onChange={onChange} appareil={appareil} />;
        case 'produits':
            return <ChoixProduits value={value} onChange={onChange} />;
        case 'rayon':
            return <ChoixRayon value={value} onChange={onChange} />;
        case 'rayons':
            return <ChoixRayon value={value} onChange={onChange} multiple />;
        case 'boutique':
            return <ChoixBoutique value={value} onChange={onChange} />;
        case 'categorie-article':
            return <ChoixCategorieArticle value={value} onChange={onChange} />;
        default:
            return <Input size="small" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    }
}

/** Un contrôle avec son libellé ; valeurs = réglages de l'onglet ; onChange(cle, valeur). */
export function Controle({ controle: c, valeurs, appareil, onChange, setAppareil }) {
    if (c.si && !c.si(valeurs || {})) return null;
    const brute = valeurs?.[c.cle];
    const v = lireValeur(brute, c.responsive, appareil);
    const h = c.responsive ? herite(brute, appareil) : undefined;
    const placeholder = h !== undefined && h !== null && typeof h !== 'object' ? String(h) : undefined;
    const changer = (x) => onChange(c.cle, ecrireValeur(brute, x, c.responsive, appareil));
    return (
        <div className={`zbe-controle zbe-controle--${c.type}`} data-testid={`zbe-ctrl-${c.cle}`}>
            <div className="zbe-controle__libelle">
                <label>{c.libelle}</label>
                {c.responsive ? (
                    <Tooltip title={`Valeur pour : ${NOMS_APPAREIL[appareil]} (cliquer pour changer d’appareil)`}>
                        <button type="button" className="zbe-controle__appareil" onClick={() => setAppareil?.(appareil === 'd' ? 't' : appareil === 't' ? 'm' : 'd')}>
                            <i className={ICONES_APPAREIL[appareil]} />
                        </button>
                    </Tooltip>
                ) : null}
            </div>
            <Champ controle={c} value={v} onChange={changer} appareil={appareil} placeholder={placeholder} />
            {c.aide ? <small className="zbe-controle__aide">{c.aide}</small> : null}
        </div>
    );
}

export function Groupe({ titre, children, ouvert: ouvertDefaut = false, testid }) {
    const [ouvert, setOuvert] = useState(ouvertDefaut);
    return (
        <section className={`zbe-groupe${ouvert ? ' zbe-groupe--ouvert' : ''}`} data-testid={testid}>
            <button type="button" className="zbe-groupe__titre" onClick={() => setOuvert(!ouvert)}>
                {titre}
                <i className={ouvert ? 'icon-chevron-up' : 'icon-chevron-down'} />
            </button>
            {ouvert ? <div className="zbe-groupe__corps">{children}</div> : null}
        </section>
    );
}
