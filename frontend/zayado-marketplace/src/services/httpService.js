import axios from 'axios';

/**
 * Client HTTP de l'API Zayado. Côté navigateur, les appels passent par /api sur la même
 * origine (relais app/api/[...chemin]/route.js → BACKEND_URL) : pas de CORS, pas d'adresse
 * interne exposée. Côté serveur (rendu Next), on appelle directement le backend.
 */
export const baseUrl =
    typeof window === 'undefined'
        ? `${(process.env.BACKEND_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')}/api`
        : '/api';

export const customHeaders = {
    Accept: 'application/json',
};

const http = axios.create({
    baseURL: baseUrl,
    headers: customHeaders,
    timeout: 20000,
});

http.interceptors.request.use((config) => {
    if (typeof window !== 'undefined') {
        try {
            const jeton = window.localStorage.getItem('zy_marketplace_jeton');
            if (jeton) config.headers.Authorization = `Bearer ${jeton}`;
        } catch {
            /* stockage indisponible (navigation privée stricte) : appel anonyme */
        }
    }
    return config;
});

export default http;
