'use client';
/**
 * Pieds de page configurables (Paramètres du site › Pied de page, 2026-12-20) : quatre dispositions de plus
 * (Colonnes, Centré, Compact, Marque), toutes réglées depuis le Page Builder : logo téléversé, menus du pied de page
 * (titres de colonnes et liens, réordonnables), couleurs, newsletter activable. Le même composant sert dans le
 * Canvas du Page Builder et sur le site : le rendu est identique.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { ReseauxSociaux, useSite } from '~/page-builder/rendu/Site';
import { urlSure } from '~/page-builder/noyau/securite';

export const MODELES_CONFIGURABLES = ['colonnes', 'centre', 'compact', 'marque'];

/** Menus à plat → colonnes : un élément « Titre de colonne » ouvre une nouvelle colonne. */
export function colonnesDuPied(menus) {
    const colonnes = [];
    for (const m of menus || []) {
        if (!m?.texte) continue;
        if (m.niveau === 'titre' || !colonnes.length) colonnes.push({ titre: m.niveau === 'titre' ? m.texte : '', liens: [] });
        if (m.niveau !== 'titre' && urlSure(m.lien)) colonnes[colonnes.length - 1].liens.push({ texte: m.texte, lien: urlSure(m.lien) });
    }
    return colonnes.filter((c) => c.titre || c.liens.length);
}

/** Variables de couleur du pied de page : appliquées à TOUS les modèles (d'origine compris). */
export function stylePied(p = {}) {
    const v = {};
    const met = (k, cle) => { if (p[cle]) v[k] = p[cle]; };
    met('--zbp-fond', 'couleur_fond');
    met('--zbp-texte', 'couleur_texte');
    met('--zbp-titres', 'couleur_titres');
    met('--zbp-liens', 'couleur_liens');
    met('--zbp-liens-survol', 'couleur_liens_survol');
    met('--zbp-bouton-fond', 'couleur_bouton_fond');
    met('--zbp-bouton-texte', 'couleur_bouton_texte');
    met('--zbp-bordure', 'couleur_bordure');
    return v;
}

export function NewsletterPied({ pied }) {
    const [email, setEmail] = useState('');
    const [etat, setEtat] = useState('');
    if (!pied?.newsletter_actif) return null;
    const envoyer = async (e) => {
        e.preventDefault();
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setEtat('erreur'); return; }
        setEtat('envoi');
        try {
            const r = await fetch('/api/leads', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim(), source: 'newsletter:pied-de-page' }),
            });
            setEtat(r.ok ? 'ok' : 'erreur');
        } catch {
            setEtat('erreur');
        }
    };
    return (
        <div className="zbp-newsletter" data-testid="pied-newsletter">
            {pied.newsletter_titre ? <h4 className="zbp-titre">{pied.newsletter_titre}</h4> : null}
            {pied.newsletter_texte ? <p className="zbp-newsletter__texte">{pied.newsletter_texte}</p> : null}
            {etat === 'ok' ? (
                <p className="zbp-newsletter__ok" role="status">{pied.newsletter_merci || 'Merci, c’est noté !'}</p>
            ) : (
                <form onSubmit={envoyer} className="zbp-newsletter__form">
                    <label className="zbp-sr" htmlFor="zbp-email">Adresse e-mail</label>
                    <input id="zbp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                        placeholder={pied.newsletter_placeholder || 'Votre adresse e-mail'} />
                    <button type="submit" disabled={etat === 'envoi'}>{pied.newsletter_bouton || 'S’inscrire'}</button>
                </form>
            )}
            {etat === 'erreur' ? <p className="zbp-newsletter__erreur" role="alert">Adresse invalide ou envoi impossible, réessayez.</p> : null}
        </div>
    );
}

function Logo({ pied }) {
    if (pied.logo_afficher === false) return null;
    const src = urlSure(pied.logo) || '/static/img/zayado-logo.png';
    const largeur = Math.min(320, Math.max(32, Number(pied.logo_largeur) || 120));
    return (
        <Link href="/" className="zbp-logo" aria-label="Accueil">
            <img src={src} alt={pied.logo_alt || 'Zayado'} style={{ width: largeur, height: 'auto' }} />
        </Link>
    );
}

function Colonnes({ colonnes }) {
    return colonnes.map((c, i) => (
        <nav key={i} className="zbp-colonne" aria-label={c.titre || 'Liens'}>
            {c.titre ? <h4 className="zbp-titre">{c.titre}</h4> : null}
            <ul>{c.liens.map((l, j) => <li key={j}><Link href={l.lien}>{l.texte}</Link></li>)}</ul>
        </nav>
    ));
}

function Contact({ pied }) {
    if (!pied.email && !pied.telephone && !pied.adresse) return null;
    return (
        <address className="zbp-contact">
            {pied.adresse ? <span>{pied.adresse}</span> : null}
            {pied.telephone ? <a href={`tel:${pied.telephone.replace(/\s/g, '')}`}>{pied.telephone}</a> : null}
            {pied.email ? <a href={`mailto:${pied.email}`}>{pied.email}</a> : null}
        </address>
    );
}

export default function PiedConfigurable() {
    const s = useSite();
    const pied = s.pied || {};
    const modele = pied.modele;
    const colonnes = colonnesDuPied(pied.menus);
    const copyright = pied.copyright || `© ${new Date().getFullYear()} Zayado. Tous droits réservés.`;
    const tousLiens = colonnes.flatMap((c) => c.liens);

    if (modele === 'compact') {
        return (
            <footer className="ps-footer zbp zbp--compact" data-testid="pied-compact">
                <div className="ps-container zbp-ligne">
                    <Logo pied={pied} />
                    {tousLiens.length ? <nav className="zbp-liens-ligne">{tousLiens.map((l, i) => <Link key={i} href={l.lien}>{l.texte}</Link>)}</nav> : null}
                    <ReseauxSociaux />
                </div>
                <div className="ps-container zbp-bas"><p>{copyright}</p></div>
            </footer>
        );
    }
    if (modele === 'centre') {
        return (
            <footer className="ps-footer zbp zbp--centre" data-testid="pied-centre">
                <div className="ps-container zbp-centre">
                    <Logo pied={pied} />
                    {pied.presentation ? <p className="zbp-presentation">{pied.presentation}</p> : null}
                    {tousLiens.length ? <nav className="zbp-liens-ligne">{tousLiens.map((l, i) => <Link key={i} href={l.lien}>{l.texte}</Link>)}</nav> : null}
                    <NewsletterPied pied={pied} />
                    <ReseauxSociaux />
                    <Contact pied={pied} />
                </div>
                <div className="ps-container zbp-bas"><p>{copyright}</p></div>
            </footer>
        );
    }
    if (modele === 'marque') {
        return (
            <footer className="ps-footer zbp zbp--marque" data-testid="pied-marque">
                <div className="zbp-bandeau">
                    <div className="ps-container zbp-bandeau__inner">
                        <div>
                            <Logo pied={pied} />
                            {pied.presentation ? <p className="zbp-presentation">{pied.presentation}</p> : null}
                        </div>
                        <NewsletterPied pied={pied} />
                    </div>
                </div>
                <div className="ps-container zbp-grille">
                    <Colonnes colonnes={colonnes} />
                    <div className="zbp-colonne">
                        {pied.texte_contact ? <h4 className="zbp-titre">{pied.texte_contact}</h4> : null}
                        <Contact pied={pied} />
                        <ReseauxSociaux />
                    </div>
                </div>
                <div className="ps-container zbp-bas"><p>{copyright}</p></div>
            </footer>
        );
    }
    // « colonnes » (par défaut des modèles configurables)
    return (
        <footer className="ps-footer zbp zbp--colonnes" data-testid="pied-colonnes">
            <div className="ps-container zbp-grille">
                <div className="zbp-colonne zbp-colonne--marque">
                    <Logo pied={pied} />
                    {pied.presentation ? <p className="zbp-presentation">{pied.presentation}</p> : null}
                    <Contact pied={pied} />
                    <ReseauxSociaux />
                </div>
                <Colonnes colonnes={colonnes} />
                {pied.newsletter_actif ? <div className="zbp-colonne"><NewsletterPied pied={pied} /></div> : null}
            </div>
            <div className="ps-container zbp-bas"><p>{copyright}</p></div>
        </footer>
    );
}

/**
 * Le pied de page du site tel que réglé (site ET Canvas du Page Builder : même composant, même rendu).
 * `parDefaut` : pied de page d'origine de la page quand aucun modèle n'est choisi.
 */
export function PiedDuSite({ parDefaut, modelesOrigine }) {
    const s = useSite();
    const pied = s.pied || {};
    if (pied.afficher === false) return null;
    const configurable = MODELES_CONFIGURABLES.includes(pied.modele);
    const Origine = (modelesOrigine || {})[pied.modele];
    return (
        <div className="zbp-theme" style={stylePied(pied)} data-testid="pied-de-page">
            {!configurable && pied.newsletter_actif ? (
                <div className="zbp zbp-newsletter-bandeau"><div className="ps-container"><NewsletterPied pied={pied} /></div></div>
            ) : null}
            {configurable ? <PiedConfigurable /> : Origine ? <Origine /> : parDefaut}
        </div>
    );
}
