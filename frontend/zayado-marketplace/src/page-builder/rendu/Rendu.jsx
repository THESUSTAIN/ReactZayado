'use client';
/**
 * Moteur de rendu des mises en page du Page Builder — le même pour le Canvas de l'éditeur, l'aperçu et la vitrine.
 *   <RenduPage doc contexte />                 vitrine : version publiée
 *   <RenduPage doc contexte enveloppes />      éditeur : chaque section, colonne et widget est enveloppé
 *                                              (sélection, barre d'outils, zones de dépôt)
 * contexte = { appareil, edition, cle, page (données de Pages, lecture seule), module (rendu du module métier),
 *              nomPage, nomModule }.
 */
import React, { Component, useEffect, useRef, useState } from 'react';
import { cssDocument } from '../noyau/css';
import { REGISTRE } from '../registre';
import { useConnecte } from '../widgets/donnees';

class Barriere extends Component {
    constructor(props) {
        super(props);
        this.state = { erreur: null };
    }

    static getDerivedStateFromError(erreur) {
        return { erreur };
    }

    componentDidUpdate(prev) {
        if (prev.cle !== this.props.cle && this.state.erreur) this.setState({ erreur: null });
    }

    render() {
        if (this.state.erreur) {
            return this.props.edition ? <div className="zb-vide zb-vide--erreur"><i className="icon-warning" /> Ce widget n’a pas pu s’afficher.</div> : null;
        }
        return this.props.children;
    }
}

/** Animation d'entrée déclenchée à l'apparition dans l'écran. */
function useApparition(actif) {
    const ref = useRef(null);
    const [vu, setVu] = useState(!actif);
    useEffect(() => {
        if (!actif || !ref.current || typeof IntersectionObserver === 'undefined') {
            setVu(true);
            return undefined;
        }
        const o = new IntersectionObserver((entrees) => {
            if (entrees.some((e) => e.isIntersecting)) {
                setVu(true);
                o.disconnect();
            }
        }, { threshold: 0.15 });
        o.observe(ref.current);
        return () => o.disconnect();
    }, [actif]);
    return [ref, vu];
}

/** Conditions d'affichage (onglet Avancé) : visiteurs connectés ou non, période. Ignorées dans l'éditeur. */
function useVisible(a, edition) {
    const connecte = useConnecte();
    const [maintenant, setMaintenant] = useState(null);
    useEffect(() => setMaintenant(Date.now()), []);
    if (edition) return true;
    if (a.condition_connexion === 'connectes' && connecte !== true) return false;
    if (a.condition_connexion === 'visiteurs' && connecte !== false) return false;
    if ((a.condition_debut || a.condition_fin) && maintenant === null) return false;
    if (a.condition_debut && new Date(a.condition_debut).getTime() > maintenant) return false;
    if (a.condition_fin && new Date(a.condition_fin).getTime() < maintenant) return false;
    return true;
}

function Noeud({ n, parent, index, contexte, enveloppes }) {
    const a = n.settings?.avance || {};
    const s = n.settings?.style || {};
    const edition = !!contexte.edition;
    const visible = useVisible(a, edition);
    const [ref, vu] = useApparition(!!a.animation && !edition);
    if (!visible) return null;
    const classes = [
        `zb-${n.id}`,
        a.classes || '',
        a.animation && !edition ? `zb-anim zb-anim--${a.animation}${vu ? ' zb-anim--vu' : ''}` : '',
    ].filter(Boolean).join(' ');
    const attributs = { id: a.css_id || undefined, ref, style: a.animation && a.animation_delai ? { animationDelay: `${Number(a.animation_delai)}ms` } : undefined };
    const enfants = (n.children || []).map((e, i) => (
        <Noeud key={e.id} n={e} parent={n} index={i} contexte={contexte} enveloppes={enveloppes} />
    ));
    let rendu;
    if (n.type === 'section') {
        const Balise = ['section', 'header', 'footer', 'aside', 'div'].includes(n.settings?.contenu?.balise) ? n.settings.contenu.balise : 'section';
        const pleine = s.largeur_contenu === 'pleine';
        rendu = (
            <Balise className={`zb-section ${pleine ? 'zb-section--pleine' : ''} ${classes}`} {...attributs}>
                <div className={`zb-section__inner ${pleine ? '' : 'ps-container'}`}>
                    {enfants}
                    {enveloppes?.FinConteneur ? <enveloppes.FinConteneur n={n} /> : null}
                </div>
            </Balise>
        );
    } else if (n.type === 'colonne') {
        rendu = (
            <div className={`zb-colonne ${classes}`} {...attributs}>
                {enfants}
                {enveloppes?.FinConteneur ? <enveloppes.FinConteneur n={n} /> : null}
            </div>
        );
    } else if (n.type === 'conteneur') {
        rendu = (
            <div className={`zb-conteneur ${classes}`} {...attributs}>
                {enfants}
                {enveloppes?.FinConteneur ? <enveloppes.FinConteneur n={n} /> : null}
            </div>
        );
    } else {
        const d = REGISTRE[n.type];
        const Composant = d?.composant;
        rendu = (
            <div className={`zb-widget zb-w-${n.type} ${classes}`} {...attributs}>
                <Barriere edition={edition} cle={JSON.stringify(n.settings?.contenu || {})}>
                    {Composant ? <Composant n={n} c={n.settings?.contenu || {}} contexte={contexte} /> : null}
                </Barriere>
            </div>
        );
    }
    const Env = enveloppes?.[n.type === 'section' ? 'Section' : n.type === 'colonne' ? 'Colonne' : 'Widget'];
    return Env ? <Env n={n} parent={parent} index={index}>{rendu}</Env> : rendu;
}

export function StylesPage({ doc, edition }) {
    const css = cssDocument(doc, { edition });
    // eslint-disable-next-line react/no-danger
    return css ? <style data-zb="page" dangerouslySetInnerHTML={{ __html: css }} /> : null;
}

export default function RenduPage({ doc, contexte = {}, enveloppes = null }) {
    const sections = doc?.sections || [];
    return (
        <div className={`zb-page ${contexte.edition ? 'zb-page--edition' : ''} ${doc?.settings?.classes || ''}`} data-testid="zb-page">
            <StylesPage doc={doc} edition={contexte.edition} />
            {sections.map((sec, i) => (
                <Noeud key={sec.id} n={sec} parent={null} index={i} contexte={contexte} enveloppes={enveloppes} />
            ))}
            {enveloppes?.FinPage ? <enveloppes.FinPage /> : null}
        </div>
    );
}
