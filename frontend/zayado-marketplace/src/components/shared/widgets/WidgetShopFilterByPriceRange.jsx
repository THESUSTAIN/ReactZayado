'use client';
import React, { useEffect, useState } from 'react';
import { Slider } from 'antd';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import http from '~/services/httpService';
import { prix } from '~/zayado/format';

/** Filtre par prix borné aux prix réellement présents dans le périmètre affiché. */
const WidgetShopFilterByPriceRange = ({ categorie, boutique }) => {
    const router = useRouter();
    const chemin = usePathname();
    const params = useSearchParams();
    const [bornes, setBornes] = useState(null);
    const [valeur, setValeur] = useState(null);

    useEffect(() => {
        let actif = true;
        http.get('/catalogue/produits', { params: { taille: 1, categorie, boutique } })
            .then(({ data }) => {
                if (!actif || data.prix.min === null) return;
                const b = [Math.floor(data.prix.min), Math.ceil(data.prix.max)];
                setBornes(b);
                setValeur([
                    Number(params.get('prix_min') ?? b[0]),
                    Number(params.get('prix_max') ?? b[1]),
                ]);
            })
            .catch(() => {});
        return () => {
            actif = false;
        };
    }, [categorie, boutique]);

    if (!bornes || bornes[0] === bornes[1]) return null;

    function appliquer(v) {
        const p = new URLSearchParams(params.toString());
        p.delete('page');
        v[0] > bornes[0] ? p.set('prix_min', v[0]) : p.delete('prix_min');
        v[1] < bornes[1] ? p.set('prix_max', v[1]) : p.delete('prix_max');
        router.push(`${chemin}${p.toString() ? `?${p}` : ''}`, { scroll: false });
    }

    return (
        <aside className="widget widget_shop">
            <figure>
                <h4 className="widget-title">Prix</h4>
                <Slider range min={bornes[0]} max={bornes[1]} value={valeur} onChange={setValeur} onChangeComplete={appliquer} aria-label="Fourchette de prix" />
                <p>
                    De {prix(valeur[0])} à {prix(valeur[1])}
                </p>
            </figure>
        </aside>
    );
};

export default WidgetShopFilterByPriceRange;
