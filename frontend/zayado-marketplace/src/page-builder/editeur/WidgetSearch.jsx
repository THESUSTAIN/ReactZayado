'use client';
import React from 'react';
import { Input } from 'antd';

/** Recherche dans la bibliothèque (nom, description, mots-clés). */
export default function WidgetSearch({ value, onChange }) {
    return (
        <Input allowClear size="middle" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Rechercher un widget…"
            prefix={<i className="icon-magnifier" />} data-testid="zbe-recherche-widget" />
    );
}

const plat = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const correspond = (d, q) => !q || plat(`${d.nom} ${d.description || ''} ${d.motsCles || ''} ${d.type}`).includes(plat(q));
