'use client';
/**
 * Canvas de l'éditeur : la page est rendue dans une IFRAME (même origine) par un portail React. Les media queries
 * s'y appliquent donc vraiment à la largeur choisie (Ordinateur 100 %, Tablette 820 px, Mobile 390 px) : le rendu
 * responsive du Canvas est celui de la vitrine. Les feuilles de style de l'application sont recopiées dans l'iframe
 * (et resynchronisées quand Next ou antd en ajoutent). Les liens et formulaires y sont neutralisés.
 *
 * Le contenu est le même moteur que la vitrine (rendu/Rendu.jsx) avec les enveloppes d'édition ; l'en-tête et le pied
 * du site sont affichés (non modifiables ici : un clic ouvre les Paramètres du site).
 */
import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import HeaderDefault from '~/components/shared/headers/HeaderDefault';
import HeaderMobile from '~/components/shared/headers/HeaderMobile';
import FooterFullwidth from '~/components/shared/footers/FooterFullwidth';
import FooterDefault from '~/components/shared/footers/FooterDefault';
import { PiedDuSite } from '~/components/shared/footers/PiedConfigurable';
import RenduPage from '../rendu/Rendu';
import { BarreAnnonce, PiedMinimal, SiteForce } from '../rendu/Site';
import { LARGEURS_APERCU } from '../noyau/css';
import { RACINE } from '../noyau/arbre';
import BuilderSection from './BuilderSection';
import BuilderColumn from './BuilderColumn';
import BuilderWidget, { FinConteneur, FinPage } from './BuilderWidget';
import { useContexteEditeur } from './operations';

const ENVELOPPES = { Section: BuilderSection, Colonne: BuilderColumn, Widget: BuilderWidget, FinConteneur, FinPage };
const RenduMemo = memo(RenduPage);

const SRCDOC = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body class="zbe-iframe"><div id="zbe-racine"></div></body></html>';

/** Recopie (et tient à jour) les feuilles de style du document parent dans l'iframe. */
function synchroniserStyles(cible) {
    let minuterie = null;
    const copier = () => {
        cible.head.querySelectorAll('[data-zbe-copie]').forEach((x) => x.remove());
        document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((n) => {
            const c = n.cloneNode(true);
            c.setAttribute('data-zbe-copie', '1');
            cible.head.appendChild(c);
        });
        // Styles injectés hors de <head> (certains composants)
        document.body.querySelectorAll(':scope > style').forEach((n) => {
            const c = n.cloneNode(true);
            c.setAttribute('data-zbe-copie', '1');
            cible.head.appendChild(c);
        });
        cible.documentElement.className = document.documentElement.className;
    };
    copier();
    const obs = new MutationObserver(() => {
        clearTimeout(minuterie);
        minuterie = setTimeout(copier, 80);
    });
    obs.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
        clearTimeout(minuterie);
        obs.disconnect();
    };
}

/** Liens et formulaires inactifs dans le Canvas (l'éditeur ne doit pas quitter la page). */
function neutraliser(doc) {
    const clic = (e) => {
        const a = e.target.closest?.('a[href], area[href]');
        if (a) e.preventDefault();
    };
    const envoi = (e) => e.preventDefault();
    doc.addEventListener('click', clic, true);
    doc.addEventListener('submit', envoi, true);
    return () => {
        doc.removeEventListener('click', clic, true);
        doc.removeEventListener('submit', envoi, true);
    };
}

/** Repère de dépôt : trait bleu avant / après l'élément visé (ou contour du conteneur visé). */
function IndicateurDepot({ doc, cibleDepot, horizontal }) {
    const [boite, setBoite] = useState(null);
    useLayoutEffect(() => {
        if (!cibleDepot || !doc || cibleDepot.ancre === RACINE || cibleDepot.cote === 'dedans') {
            setBoite(null);
            return;
        }
        const el = doc.querySelector(`[data-zb-id="${cibleDepot.ancre}"]`);
        if (!el) {
            setBoite(null);
            return;
        }
        const r = el.getBoundingClientRect();
        const sx = doc.defaultView.scrollX;
        const sy = doc.defaultView.scrollY;
        const h = horizontal(cibleDepot.ancre);
        if (h) {
            const x = cibleDepot.cote === 'avant' ? r.left : r.right;
            setBoite({ left: x + sx - 2, top: r.top + sy, width: 4, height: r.height });
        } else {
            const y = cibleDepot.cote === 'avant' ? r.top : r.bottom;
            setBoite({ left: r.left + sx, top: y + sy - 2, width: r.width, height: 4 });
        }
    }, [cibleDepot, doc, horizontal]);
    if (!boite) return null;
    return <div className="zbe-indicateur" style={boite} data-testid="zbe-indicateur" />;
}

const PIEDS = { complet: FooterFullwidth, simple: FooterDefault, minimal: PiedMinimal };

function CadreSite({ children, zone, ouvrirSite }) {
    return (
        <div className={`zbe-cadre-site zbe-cadre-site--${zone}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); ouvrirSite?.(zone); }} data-testid={`zbe-site-${zone}`}>
            <span className="zbe-cadre-site__etiquette"><i className="icon-cog" /> {zone === 'entete' ? 'En-tête du site' : 'Pied de page du site'} — Paramètres du site</span>
            <div className="zbe-cadre-site__contenu">{children}</div>
        </div>
    );
}

export default function BuilderCanvas({ doc, contexte, site, afficherSite = true, ouvrirSite, surDocument, pleinEcran, apercu }) {
    const ed = useContexteEditeur();
    const iframe = useRef(null);
    const [racine, setRacine] = useState(null);
    const largeur = ed.appareil === 'd' ? '100%' : `${LARGEURS_APERCU[ed.appareil]}px`;

    useEffect(() => {
        const f = iframe.current;
        if (!f) return undefined;
        let defaire = [];
        const pret = () => {
            const d = f.contentDocument;
            if (!d || !d.getElementById('zbe-racine')) return;
            defaire.forEach((x) => x());
            defaire = [synchroniserStyles(d), neutraliser(d)];
            const quitter = (e) => {
                if (!e.relatedTarget) ed.proposer(null);
            };
            d.addEventListener('dragleave', quitter);
            const sortie = () => ed.setSurvol(null);
            d.documentElement.addEventListener('mouseleave', sortie);
            defaire.push(() => {
                d.removeEventListener('dragleave', quitter);
                d.documentElement.removeEventListener('mouseleave', sortie);
            });
            setRacine(d.getElementById('zbe-racine'));
            surDocument?.(d);
        };
        f.addEventListener('load', pret);
        pret();
        return () => {
            f.removeEventListener('load', pret);
            defaire.forEach((x) => x());
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const page = doc?.settings || {};
    const contenu = (
        <SiteForce reglages={site}>
            <div className={`zbe-contenu${apercu ? ' zbe-contenu--apercu' : ''}`} onClick={() => (apercu ? null : ed.selectionner(null))} data-appareil={ed.appareil}>
                {afficherSite && !page.masquer_entete ? (
                    <CadreSite zone="entete" ouvrirSite={apercu ? null : ouvrirSite}>
                        <BarreAnnonce />
                        <HeaderDefault />
                        <HeaderMobile />
                    </CadreSite>
                ) : null}
                <main className="zbe-zone-page">
                    <RenduMemo doc={doc} contexte={contexte} enveloppes={apercu ? null : ENVELOPPES} />
                </main>
                {afficherSite && !page.masquer_pied ? (
                    <CadreSite zone="pied" ouvrirSite={apercu ? null : ouvrirSite}><PiedDuSite parDefaut={<FooterFullwidth />} modelesOrigine={PIEDS} /></CadreSite>
                ) : null}
                <IndicateurDepot doc={racine?.ownerDocument} cibleDepot={ed.cibleDepot} horizontal={ed.horizontal} />
            </div>
        </SiteForce>
    );

    return (
        <div className={`zbe-canvas zbe-canvas--${ed.appareil}${pleinEcran ? ' zbe-canvas--plein' : ''}`} data-testid="zbe-canvas">
            <div className="zbe-canvas__cadre" style={{ width: largeur }}>
                <iframe ref={iframe} title="Canvas du Page Builder" srcDoc={SRCDOC} className="zbe-canvas__iframe" data-testid="zbe-iframe" />
            </div>
            {racine ? createPortal(contenu, racine) : null}
        </div>
    );
}
