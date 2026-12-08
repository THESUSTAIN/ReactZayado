'use client';
/**
 * Menu contextuel (clic droit dans le Canvas) : Modifier, Dupliquer, Copier, Coller, Coller le style,
 * Enregistrer comme modèle, Monter, Descendre, Supprimer. Les actions interdites sur un composant système sont grisées.
 */
import React, { useEffect } from 'react';
import { trouver } from '../noyau/arbre';
import { estProtege } from './operations';

export default function MenuContextuel({ menu, fermer, ed, doc }) {
    useEffect(() => {
        if (!menu) return undefined;
        const f = () => fermer();
        const t = setTimeout(() => {
            window.addEventListener('click', f);
            window.addEventListener('blur', f);
            menu.vue?.addEventListener('click', f);
            menu.vue?.addEventListener('scroll', f);
        }, 0);
        return () => {
            clearTimeout(t);
            window.removeEventListener('click', f);
            window.removeEventListener('blur', f);
            menu.vue?.removeEventListener('click', f);
            menu.vue?.removeEventListener('scroll', f);
        };
    }, [menu, fermer]);
    if (!menu) return null;
    const n = trouver(doc, menu.id);
    if (!n) return null;
    const protege = estProtege(n);
    const pp = ed.lirePressePapiers();
    const items = [
        { cle: 'modifier', libelle: 'Modifier', icone: 'icon-pencil', action: () => ed.selectionner(n.id) },
        { cle: 'dupliquer', libelle: 'Dupliquer', icone: 'icon-copy', action: () => ed.cmd.dupliquer(n.id), off: protege, raccourci: 'Ctrl+D' },
        null,
        { cle: 'copier', libelle: 'Copier', icone: 'icon-clipboard-down', action: () => ed.cmd.copier(n.id), off: protege, raccourci: 'Ctrl+C' },
        { cle: 'coller', libelle: 'Coller', icone: 'icon-paste', action: () => ed.cmd.coller(n.id), off: !pp, raccourci: 'Ctrl+V' },
        { cle: 'coller-style', libelle: 'Coller le style', icone: 'icon-palette', action: () => ed.cmd.collerStyle(n.id), off: !pp },
        null,
        { cle: 'modele', libelle: 'Enregistrer comme modèle', icone: 'icon-layers', action: () => ed.cmd.enregistrerModele(n.id), off: protege },
        { cle: 'monter', libelle: 'Monter', icone: 'icon-arrow-up', action: () => ed.cmd.monter(n.id) },
        { cle: 'descendre', libelle: 'Descendre', icone: 'icon-arrow-down', action: () => ed.cmd.descendre(n.id) },
        null,
        { cle: 'supprimer', libelle: 'Supprimer', icone: 'icon-trash2', action: () => ed.cmd.supprimer(n.id), off: protege, danger: true, raccourci: 'Suppr' },
    ];
    const x = Math.min(menu.x, window.innerWidth - 240);
    const y = Math.min(menu.y, window.innerHeight - 380);
    return (
        <ul className="zbe-menu" style={{ left: x, top: y }} role="menu" data-testid="zbe-menu" onClick={(e) => e.stopPropagation()}>
            {items.map((it, i) => (it ? (
                <li key={it.cle} role="menuitem" aria-disabled={!!it.off} className={`${it.off ? 'off' : ''}${it.danger ? ' danger' : ''}`}
                    onClick={() => { if (it.off) return; it.action(); fermer(); }} data-testid={`zbe-menu-${it.cle}`}>
                    <i className={it.icone} /> {it.libelle}{it.raccourci ? <kbd>{it.raccourci}</kbd> : null}
                </li>
            ) : <li key={`s${i}`} className="sep" />))}
        </ul>
    );
}
