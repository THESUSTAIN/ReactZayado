'use client';
import { useEffect, useState } from 'react';
import http from '~/services/httpService';

/* Fonctionnalités activées sur le serveur (GET /api/fonctionnalites, public, sans secret).
   shopify : MARKETPLACE_ACTIVE_Shopify (false par défaut) — à false, tout ce qui concerne Shopify est masqué. */
const DEFAUT = { shopify: false };
let cache = null;
let promesse = null;

export function chargerFonctionnalites() {
    if (cache) return Promise.resolve(cache);
    if (!promesse) {
        promesse = http
            .get('/fonctionnalites')
            .then(({ data }) => {
                cache = { ...DEFAUT, ...(data || {}) };
                return cache;
            })
            .catch(() => DEFAUT)
            .finally(() => {
                promesse = null;
            });
    }
    return promesse;
}

export function useFonctionnalites() {
    const [f, setF] = useState(cache || DEFAUT);
    useEffect(() => {
        let vivant = true;
        chargerFonctionnalites().then((d) => {
            if (vivant) setF(d);
        });
        return () => {
            vivant = false;
        };
    }, []);
    return f;
}
