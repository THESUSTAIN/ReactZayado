/**
 * Client HTTP de l'API Zayado — sans interface, sans dépendance.
 * Base relative « /api » : chaque domaine (app., admin., entreprise.) relaie /api vers le même backend,
 * donc aucun CORS et aucun jeton ne quitte son domaine.
 * Contrat identique à frontend/zayado-frontend/src/lib/api.ts (ApiError, apiGet…, errorMessage).
 */
export const BASE_API = "/api";

/** Clé du jeton dans le stockage du domaine (la même sur chaque domaine ; chaque domaine a son propre stockage). */
export const CLE_JETON = "kairos_access_token";
/** Ancien nom, gardé pour le code repris du frontend standard. */
export const TOKEN_KEY = CLE_JETON;

export interface Stockage {
  getItem(cle: string): string | null;
  setItem(cle: string, valeur: string): void;
  removeItem(cle: string): void;
}

function stockageNavigateur(): Stockage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function lireJeton(stockage: Stockage | null = stockageNavigateur()): string | null {
  try {
    return stockage?.getItem(CLE_JETON) ?? null;
  } catch {
    return null;
  }
}

export function ecrireJeton(jeton: string | null, stockage: Stockage | null = stockageNavigateur()): void {
  try {
    if (jeton) stockage?.setItem(CLE_JETON, jeton);
    else stockage?.removeItem(CLE_JETON);
  } catch {
    /* stockage indisponible (navigation privée stricte) */
  }
}

export function authHeaders(stockage: Stockage | null = stockageNavigateur()): Record<string, string> {
  const t = lireJeton(stockage);
  return t ? { Authorization: `Bearer ${t}` } : {};
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type Corps = unknown;

async function requete<T>(methode: string, chemin: string, corps?: Corps): Promise<T> {
  const res = await fetch(`${BASE_API}${chemin}`, {
    method: methode,
    headers: { ...authHeaders(), ...(corps === undefined ? {} : { "Content-Type": "application/json" }) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  if (!res.ok) {
    const erreur = await res.json().catch(() => null);
    throw new ApiError(res.status, erreur);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const apiGet = <T>(chemin: string) => requete<T>("GET", chemin);
export const apiPost = <T>(chemin: string, corps?: Corps) => requete<T>("POST", chemin, corps ?? null);
export const apiPut = <T>(chemin: string, corps?: Corps) => requete<T>("PUT", chemin, corps ?? null);
export const apiPatch = <T>(chemin: string, corps?: Corps) => requete<T>("PATCH", chemin, corps ?? null);
export const apiDelete = <T>(chemin: string) => requete<T>("DELETE", chemin);

export async function apiUpload<T>(chemin: string, form: FormData): Promise<T> {
  const res = await fetch(`${BASE_API}${chemin}`, { method: "POST", body: form, headers: authHeaders() });
  if (!res.ok) {
    const erreur = await res.json().catch(() => null);
    throw new ApiError(res.status, erreur);
  }
  return (await res.json()) as T;
}

export function errorMessage(err: unknown, repli = "Une erreur est survenue"): string {
  if (err instanceof ApiError) {
    const detail = (err.body as { detail?: unknown } | null)?.detail;
    if (typeof detail === "string") return detail;
  }
  return repli;
}
