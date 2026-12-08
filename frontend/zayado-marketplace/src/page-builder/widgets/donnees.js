'use client';
/**
 * Données dynamiques des widgets : lues aux API publiques de la Marketplace au moment de l'affichage.
 * Le Builder ne stocke que des paramètres (source, nombre, rayon…) — jamais les fiches, boutiques ou articles.
 */
import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import http from '~/services/httpService';
import { boutiqueVersMartfury, versMartfury } from '~/services/zayado/catalogue';

export const SOURCES_PRODUITS = [
    { value: 'recents', label: 'Nouveautés (les plus récents)' },
    { value: 'vedettes', label: 'Recommandés (mis en avant)' },
    { value: 'promotions', label: 'Promotions (prix barré)' },
    { value: 'meilleures-ventes', label: 'Meilleures ventes' },
    { value: 'favoris', label: 'Favoris du visiteur' },
    { value: 'prix-croissants', label: 'Petits prix' },
    { value: 'prix-decroissants', label: 'Prix décroissants' },
    { value: 'alphabetique', label: 'Ordre alphabétique' },
    { value: 'rayon', label: 'Un rayon' },
    { value: 'boutique', label: 'Une boutique' },
    { value: 'selection', label: 'Sélection manuelle' },
];
export const SOURCES_SERVICES = SOURCES_PRODUITS.filter((s) => !['favoris'].includes(s.value));
const TRI = { recents: 'recent', 'prix-croissants': 'prix_asc', 'prix-decroissants': 'prix_desc', alphabetique: 'titre' };
const PAR_IDS = new Set(['vedettes', 'promotions', 'meilleures-ventes', 'favoris', 'selection']);

/**
 * Fiches en ligne selon la source. pageVoulue / nombre : pagination du catalogue (ou en mémoire pour les sources
 * par identifiants). Renvoie { items, total, pages, chargement, erreur }.
 */
export function useProduits({ source = 'recents', nombre = 8, page = 1, rayon = '', boutique = '', ids = [], type = '', cumul = false }) {
    const favoris = useSelector((s) => s.ecommerce?.wishlistItems || []);
    const idsFavoris = useMemo(() => favoris.map((x) => (x && typeof x === 'object' ? x.id : x)).filter(Boolean).join(','), [favoris]);
    const idsSelection = (ids || []).join(',');
    const [etat, setEtat] = useState({ items: [], total: 0, pages: 1, chargement: true, erreur: '' });
    useEffect(() => {
        let actif = true;
        const taille = Math.max(1, Math.min(Number(nombre) || 8, 48));
        (async () => {
            setEtat((e) => ({ ...e, chargement: true, erreur: '' }));
            try {
                let params = { taille, page, tri: TRI[source] || 'recent' };
                if (type) params.type = type;
                if (source === 'rayon' && rayon) params.categorie = rayon;
                if (source === 'boutique' && boutique) params.boutique = boutique;
                if (PAR_IDS.has(source)) {
                    let liste = [];
                    if (source === 'favoris') liste = idsFavoris ? idsFavoris.split(',') : [];
                    else if (source === 'selection') liste = idsSelection ? idsSelection.split(',') : [];
                    else liste = (await http.get('/cms/builder/selections', { params: { source } })).data.ids || [];
                    if (!liste.length) {
                        if (actif) setEtat({ items: [], total: 0, pages: 1, chargement: false, erreur: '' });
                        return;
                    }
                    params = { ids: liste.slice(0, 100).join(','), taille: 48, page: 1, ...(type ? { type } : {}) };
                    const { data } = await http.get('/catalogue/produits', { params });
                    const tous = data.items.map(versMartfury);
                    const debut = cumul ? 0 : (page - 1) * taille;
                    if (actif) setEtat({ items: tous.slice(debut, page * taille), total: tous.length, pages: Math.max(1, Math.ceil(tous.length / taille)), chargement: false, erreur: '' });
                    return;
                }
                if (cumul && page > 1) params = { ...params, taille: Math.min(taille * page, 48), page: 1 };
                const { data } = await http.get('/catalogue/produits', { params });
                if (actif) setEtat({ items: data.items.map(versMartfury), total: data.total, pages: Math.max(1, Math.ceil(data.total / taille)), chargement: false, erreur: '' });
            } catch (e) {
                if (actif) setEtat({ items: [], total: 0, pages: 1, chargement: false, erreur: 'Données indisponibles pour le moment.' });
            }
        })();
        return () => {
            actif = false;
        };
    }, [source, nombre, page, rayon, boutique, idsSelection, idsFavoris, type, cumul]);
    return etat;
}

export function useRayons() {
    const [rayons, setRayons] = useState(null);
    useEffect(() => {
        http.get('/catalogue/categories').then((r) => setRayons(r.data.items || [])).catch(() => setRayons([]));
    }, []);
    return rayons;
}

export function useBoutiques(recherche = '') {
    const [boutiques, setBoutiques] = useState(null);
    useEffect(() => {
        http.get('/catalogue/boutiques', { params: recherche ? { q: recherche } : {} })
            .then((r) => setBoutiques((r.data.items || []).map((b) => ({ ...boutiqueVersMartfury(b), logo: b.logo }))))
            .catch(() => setBoutiques([]));
    }, [recherche]);
    return boutiques;
}

export function useArticles({ categorie = '', page = 1 } = {}) {
    const [res, setRes] = useState(null);
    useEffect(() => {
        let actif = true;
        http.get('/cms/articles', { params: { categorie, page } })
            .then((r) => actif && setRes(r.data))
            .catch(() => actif && setRes({ items: [], total: 0, par_page: 12 }));
        return () => {
            actif = false;
        };
    }, [categorie, page]);
    return res;
}

export function useCategoriesArticles() {
    const [cats, setCats] = useState([]);
    useEffect(() => {
        http.get('/cms/categories-articles').then((r) => setCats(r.data.items || [])).catch(() => setCats([]));
    }, []);
    return cats;
}

export function useBannieres(emplacement) {
    const [items, setItems] = useState(null);
    useEffect(() => {
        if (!emplacement) return setItems([]);
        http.get('/cms/bannieres', { params: { emplacement } }).then((r) => setItems(r.data.items || [])).catch(() => setItems([]));
        return undefined;
    }, [emplacement]);
    return items;
}

export function useConnecte() {
    const jeton = useSelector((s) => s.user?.isLoggedIn ?? s.user?.connecte);
    const [local, setLocal] = useState(null);
    useEffect(() => {
        try {
            setLocal(!!window.localStorage.getItem('zy_marketplace_jeton'));
        } catch {
            setLocal(false);
        }
    }, [jeton]);
    return local;
}
