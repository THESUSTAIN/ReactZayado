'use client';
/**
 * Sections éditoriales de la vitrine Zayado (2026-12-19). Inspirées des sections du thème Shopify zayado.net
 * (zayado-hero, zayado-douleurs, zayado-univers, zayado-cartes, zayado-bandeau) : mêmes couleurs (bleu nuit, ivoire,
 * champagne), même typographie (Poppins, un mot manuscrit en Caveat).
 *
 * Tous les textes, images et liens sont des réglages du widget : modifiables dans le Page Builder, sans code.
 * Aucun texte n'est écrit ici en dur, à l'exception des messages techniques (envoi du formulaire).
 */
import React, { useState } from 'react';
import { Lien } from './base';

const urlSure = (u) => {
    const s = String(u || '').trim();
    return s.startsWith('#') || (s.startsWith('/') && !s.startsWith('//')) || /^https?:\/\//i.test(s) || /^(mailto|tel):/i.test(s) ? s : '';
};

/** Titre avec, en option, un mot manuscrit (Caveat) à la fin : « La maison des entrepreneurs qui avancent en | équilibre ». */
function TitreZ({ titre, mot, balise = 'h2', className = 'zz-titre' }) {
    if (!titre && !mot) return null;
    const B = ['h1', 'h2', 'h3'].includes(balise) ? balise : 'h2';
    return (
        <B className={className}>
            {titre}
            {mot ? (
                <>
                    {' '}
                    <span className="zz-main">{mot}</span>
                </>
            ) : null}
        </B>
    );
}

function EnTete({ c, centre = false, sombre = false }) {
    if (!c.surtitre && !c.titre && !c.mot && !c.texte) return null;
    return (
        <div className={`zz-entete ${centre ? 'zz-entete--centre' : ''}`}>
            {c.surtitre ? <p className="zz-surtitre">{c.surtitre}</p> : null}
            <TitreZ titre={c.titre} mot={c.mot} />
            {c.texte ? <p className={`zz-texte ${sombre ? 'zz-texte--clair' : ''}`}>{c.texte}</p> : null}
        </div>
    );
}

function Boutons({ boutons = [], sombre = false }) {
    const liste = (boutons || []).filter((b) => b?.texte && urlSure(b.lien));
    if (!liste.length) return null;
    return (
        <div className="zz-actions">
            {liste.map((b, i) => (
                <Lien key={i} href={urlSure(b.lien)} className={`zz-btn ${i === 0 ? 'zz-btn--plein' : 'zz-btn--ligne'} ${sombre ? 'zz-btn--sur-sombre' : ''}`}>
                    {b.texte}
                </Lien>
            ))}
        </div>
    );
}

const fondClasse = (fond) => `zz-fond--${['nuit', 'pierre', 'ivoire', 'blanc'].includes(fond) ? fond : 'ivoire'}`;
const Etiquette = ({ texte, variante }) => (texte ? <span className={`zz-etiquette zz-etiquette--${variante || 'neutre'}`}>{texte}</span> : null);
/** Couleur de l'étiquette selon son texte : « Disponible » (vert), « Sur demande » (champagne), « Bientôt » (bleu). */
const varianteEtiquette = (t) => {
    const s = String(t || '').toLowerCase();
    if (s.includes('dispon')) return 'ok';
    if (s.includes('demande')) return 'demande';
    if (s.includes('bient')) return 'bientot';
    return 'neutre';
};

// ── Grand bandeau d'accueil ──
export function HeroZ({ c }) {
    const sombre = c.fond !== 'ivoire';
    return (
        <section className={`zz-section zz-hero ${fondClasse(sombre ? 'nuit' : 'ivoire')}`}>
            <div className="zz-wrap zz-hero__grille">
                <div className="zz-hero__texte">
                    {c.surtitre ? <p className="zz-surtitre">{c.surtitre}</p> : null}
                    <TitreZ titre={c.titre} mot={c.mot} balise="h1" className="zz-titre zz-titre--xl" />
                    {c.texte ? <p className={`zz-texte zz-texte--l ${sombre ? 'zz-texte--clair' : ''}`}>{c.texte}</p> : null}
                    <Boutons boutons={c.boutons} sombre={sombre} />
                    {c.note ? <p className="zz-note">{c.note}</p> : null}
                </div>
                {c.image ? (
                    <div className="zz-hero__visuel">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={urlSure(c.image)} alt={c.image_alt || ''} className="zz-hero__img" loading="eager" />
                        {c.citation ? <p className="zz-hero__citation">{c.citation}</p> : null}
                    </div>
                ) : null}
            </div>
        </section>
    );
}

// ── Grille de cartes (formes de soutien, piliers, espaces) ──
export function CartesZ({ c }) {
    const cartes = (c.cartes || []).filter((x) => x?.titre);
    const sombre = c.fond === 'nuit';
    const colonnes = [2, 3, 4].includes(Number(c.colonnes)) ? Number(c.colonnes) : 3;
    return (
        <section className={`zz-section ${fondClasse(c.fond)}`}>
            <div className="zz-wrap">
                <EnTete c={c} centre={c.centre} sombre={sombre} />
                <div className={`zz-cartes zz-cartes--${colonnes}`}>
                    {cartes.map((x, i) => {
                        const lien = urlSure(x.lien);
                        const corps = (
                            <>
                                {x.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={urlSure(x.image)} alt="" className="zz-carte__img" loading="lazy" />
                                ) : null}
                                <div className="zz-carte__corps">
                                    <div className="zz-carte__haut">
                                        {x.question ? <p className="zz-carte__question">{x.question}</p> : <span />}
                                        <Etiquette texte={x.etiquette} variante={varianteEtiquette(x.etiquette)} />
                                    </div>
                                    <h3 className="zz-carte__titre">{x.titre}</h3>
                                    {x.texte ? <p className="zz-carte__texte">{x.texte}</p> : null}
                                    {lien && x.lien_texte ? <span className="zz-carte__lien">{x.lien_texte} →</span> : null}
                                </div>
                            </>
                        );
                        return lien ? (
                            <Lien key={i} href={lien} className="zz-carte zz-carte--lien">{corps}</Lien>
                        ) : (
                            <div key={i} className="zz-carte">{corps}</div>
                        );
                    })}
                </div>
                <Boutons boutons={c.boutons} sombre={sombre} />
            </div>
        </section>
    );
}

// ── Étapes numérotées (comment Zayado partage la charge) ──
export function EtapesZ({ c }) {
    const etapes = (c.etapes || []).filter((x) => x?.titre);
    const sombre = c.fond === 'nuit';
    return (
        <section className={`zz-section ${fondClasse(c.fond)}`}>
            <div className="zz-wrap">
                <EnTete c={c} centre sombre={sombre} />
                <ol className="zz-etapes">
                    {etapes.map((x, i) => (
                        <li key={i} className="zz-etape">
                            <span className="zz-etape__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                            <h3 className="zz-etape__titre">{x.titre}</h3>
                            {x.texte ? <p className="zz-etape__texte">{x.texte}</p> : null}
                        </li>
                    ))}
                </ol>
                {c.note ? <p className="zz-note zz-note--centre">{c.note}</p> : null}
                <Boutons boutons={c.boutons} sombre={sombre} />
            </div>
        </section>
    );
}

// ── Chiffres sourcés (le constat) ──
export function ChiffresZ({ c }) {
    const chiffres = (c.chiffres || []).filter((x) => x?.valeur);
    const sombre = c.fond === 'nuit';
    return (
        <section className={`zz-section ${fondClasse(c.fond)}`}>
            <div className="zz-wrap">
                <EnTete c={c} centre sombre={sombre} />
                <div className="zz-chiffres">
                    {chiffres.map((x, i) => (
                        <div key={i} className="zz-chiffre">
                            <p className="zz-chiffre__valeur">{x.valeur}</p>
                            <p className="zz-chiffre__texte">{x.texte}</p>
                        </div>
                    ))}
                </div>
                {c.source ? <p className="zz-source">Source : {c.source}</p> : null}
                {c.conclusion ? <p className="zz-conclusion">{c.conclusion}</p> : null}
            </div>
        </section>
    );
}

// ── Image et texte (délégation, séjours, marketplace…) ──
export function ImageTexteZ({ c }) {
    const sombre = c.fond === 'nuit';
    const points = (c.points || []).filter((x) => x?.texte);
    return (
        <section className={`zz-section ${fondClasse(c.fond)}`}>
            <div className={`zz-wrap zz-it ${c.image_position === 'droite' ? 'zz-it--droite' : ''}`}>
                {c.image ? (
                    <div className="zz-it__visuel">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={urlSure(c.image)} alt={c.image_alt || ''} className="zz-it__img" loading="lazy" />
                    </div>
                ) : null}
                <div className="zz-it__texte">
                    <Etiquette texte={c.etiquette} variante={varianteEtiquette(c.etiquette)} />
                    {c.surtitre ? <p className="zz-surtitre">{c.surtitre}</p> : null}
                    <TitreZ titre={c.titre} mot={c.mot} />
                    {c.texte ? <p className={`zz-texte ${sombre ? 'zz-texte--clair' : ''}`}>{c.texte}</p> : null}
                    {points.length ? (
                        <ul className="zz-points">
                            {points.map((x, i) => (
                                <li key={i}>
                                    {x.titre ? <strong>{x.titre}</strong> : null}
                                    <span>{x.texte}</span>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                    <Boutons boutons={c.boutons} sombre={sombre} />
                    {c.note ? <p className="zz-note">{c.note}</p> : null}
                </div>
            </div>
        </section>
    );
}

// ── Liste d'attente (« Être prévenu ») : enregistre l'adresse dans les contacts Zayado (POST /api/leads) ──
export function ListeAttenteZ({ c, contexte }) {
    const [email, setEmail] = useState('');
    const [accord, setAccord] = useState(false);
    const [etat, setEtat] = useState('');
    const liste = String(c.liste || 'sejours').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'sejours';
    async function envoyer(e) {
        e.preventDefault();
        if (contexte?.edition) return;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setEtat('email');
        if (!accord) return setEtat('accord');
        setEtat('envoi');
        try {
            const r = await fetch('/api/leads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim(), source: `liste-attente:${liste}` }),
            });
            setEtat(r.ok ? 'ok' : 'erreur');
        } catch {
            setEtat('erreur');
        }
    }
    const sombre = c.fond === 'nuit';
    return (
        <div className={`zz-attente ${sombre ? 'zz-attente--sombre' : ''}`} data-testid="zz-liste-attente">
            {c.titre ? <h3 className="zz-attente__titre">{c.titre}</h3> : null}
            {c.texte ? <p className="zz-attente__texte">{c.texte}</p> : null}
            {etat === 'ok' ? (
                <p className="zz-attente__ok" role="status">{c.message_succes || 'C’est noté : nous vous préviendrons.'}</p>
            ) : (
                <form className="zz-attente__form" onSubmit={envoyer} noValidate>
                    <label className="zz-sr" htmlFor={`zz-attente-${liste}`}>Adresse e-mail</label>
                    <input id={`zz-attente-${liste}`} type="email" autoComplete="email" required value={email}
                        onChange={(e) => setEmail(e.target.value)} placeholder={c.placeholder || 'Votre adresse e-mail'} />
                    <button type="submit" className="zz-btn zz-btn--plein" disabled={etat === 'envoi'}>
                        {etat === 'envoi' ? 'Envoi…' : c.bouton_texte || 'Être prévenu'}
                    </button>
                    <label className="zz-attente__accord">
                        <input type="checkbox" checked={accord} onChange={(e) => setAccord(e.target.checked)} />
                        <span>{c.mention || 'J’accepte d’être prévenu par e-mail de l’ouverture de cette offre. Désinscription en un clic.'}</span>
                    </label>
                    {etat === 'email' ? <p className="zz-attente__erreur" role="alert">Adresse e-mail invalide.</p> : null}
                    {etat === 'accord' ? <p className="zz-attente__erreur" role="alert">Cochez la case pour être prévenu.</p> : null}
                    {etat === 'erreur' ? <p className="zz-attente__erreur" role="alert">Envoi impossible pour le moment. Réessayez plus tard.</p> : null}
                </form>
            )}
        </div>
    );
}

// ── Bandeau d'appel à l'action ──
export function BandeauZ({ c }) {
    const sombre = c.fond !== 'ivoire' && c.fond !== 'pierre';
    return (
        <section className={`zz-section zz-bandeau ${fondClasse(sombre ? 'nuit' : c.fond)}`}>
            <div className="zz-wrap zz-bandeau__inner">
                {c.surtitre ? <p className="zz-surtitre">{c.surtitre}</p> : null}
                <TitreZ titre={c.titre} mot={c.mot} />
                {c.texte ? <p className={`zz-texte ${sombre ? 'zz-texte--clair' : ''}`}>{c.texte}</p> : null}
                <Boutons boutons={c.boutons} sombre={sombre} />
            </div>
        </section>
    );
}
