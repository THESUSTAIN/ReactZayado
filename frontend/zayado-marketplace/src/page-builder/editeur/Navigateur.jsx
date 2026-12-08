'use client';
/**
 * Navigateur : arborescence de la page (Section › Colonne › Widget). Clic : sélection ; glisser une ligne sur une
 * autre : déplacement (mêmes règles que le Canvas) ; œil : masquer / afficher sur l'appareil affiché.
 */
import React, { useState } from 'react';
import { Empty } from 'antd';
import { peutContenir, position } from '../noyau/arbre';
import { definition } from '../registre';
import { nomNoeud } from './BuilderWidget';
import { estProtege } from './operations';

let deplace = null;

function Ligne({ n, ed, profondeur, doc }) {
    const [ouvert, setOuvert] = useState(true);
    const [survol, setSurvol] = useState('');
    const enfants = n.children || [];
    const masque = !!n.settings?.avance?.[`masquer_${ed.appareil}`];
    const icone = definition(n.type)?.icone || (n.type === 'colonne' ? 'icon-border-vertical' : 'icon-border-outer');
    const deposer = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setSurvol('');
        if (!deplace || deplace === n.id) return;
        const objet = { genre: 'deplacer', id: deplace };
        const pos = position(doc, n.id);
        const type = (ed.trouver(deplace) || {}).type;
        if (survol === 'dedans' && peutContenir(n.type, type)) ed.deposerA(objet, { parentId: n.id, index: enfants.length });
        else if (pos && peutContenir(pos.parentType, type)) ed.deposerA(objet, { parentId: pos.parentId, index: pos.index + (survol === 'avant' ? 0 : 1) });
        deplace = null;
    };
    return (
        <li>
            <div className={`zbe-nav__ligne${ed.selection === n.id ? ' actif' : ''}${survol ? ` zbe-nav__ligne--${survol}` : ''}${masque ? ' masque' : ''}`}
                style={{ paddingLeft: 8 + profondeur * 14 }}
                onClick={() => ed.selectionner(n.id)}
                onMouseEnter={() => ed.setSurvol(n.id)}
                draggable
                onDragStart={(e) => { e.stopPropagation(); deplace = n.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.id); }}
                onDragOver={(e) => {
                    if (!deplace) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    const y = (e.clientY - r.top) / r.height;
                    setSurvol(y < 0.3 ? 'avant' : y > 0.7 || !n.children ? 'apres' : 'dedans');
                }}
                onDragLeave={() => setSurvol('')}
                onDrop={deposer}
                data-testid={`zbe-nav-${n.id}`}>
                {enfants.length ? (
                    <button type="button" className="zbe-nav__plier" onClick={(e) => { e.stopPropagation(); setOuvert(!ouvert); }}>
                        <i className={ouvert ? 'icon-chevron-down' : 'icon-chevron-right'} />
                    </button>
                ) : <span className="zbe-nav__plier" />}
                <i className={icone} />
                <span className="zbe-nav__nom">{n.settings?.avance?.css_id ? `${nomNoeud(n)} #${n.settings.avance.css_id}` : nomNoeud(n)}</span>
                {estProtege(n) ? <i className="icon-lock" title="Protégé" /> : null}
                <button type="button" className="zbe-nav__oeil" title={masque ? 'Afficher sur cet appareil' : 'Masquer sur cet appareil'}
                    onClick={(e) => { e.stopPropagation(); ed.majReglage(n.id, 'avance', `masquer_${ed.appareil}`, masque ? undefined : true); }}>
                    <i className={masque ? 'icon-eye-crossed' : 'icon-eye'} />
                </button>
            </div>
            {ouvert && enfants.length ? (
                <ul>{enfants.map((x) => <Ligne key={x.id} n={x} ed={ed} profondeur={profondeur + 1} doc={doc} />)}</ul>
            ) : null}
        </li>
    );
}

export default function Navigateur({ ed, doc }) {
    const sections = doc.sections || [];
    return (
        <div className="zbe-nav" data-testid="zbe-navigateur" onMouseLeave={() => ed.setSurvol(null)}>
            {sections.length ? <ul>{sections.map((s) => <Ligne key={s.id} n={s} ed={ed} profondeur={0} doc={doc} />)}</ul> : <Empty description="Page vide" />}
        </div>
    );
}
