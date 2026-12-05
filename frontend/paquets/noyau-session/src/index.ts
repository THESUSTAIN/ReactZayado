/**
 * Session commune aux trois domaines Zayado — sans interface.
 *
 * Connexion : toujours la page commune de app.zayado.net. Un domaine qui n'a pas de session envoie
 * l'utilisateur vers le relais `<app>/auth/vers/<espace>?chemin=…` (connexion si besoin, puis transfert).
 * Le relais revient sur `<espace>/auth/retour#code=…&suite=…` : le code est dans le fragment (#), que le
 * navigateur n'envoie jamais au serveur ; il est échangé contre un jeton par le backend
 * (POST /api/auth/transfert/echange), qui vérifie usage unique, délai, domaine (Origin) et droits.
 * Les droits restent vérifiés par le backend sur chaque route : la garde côté interface n'est qu'un aiguillage.
 */
import { BASE_API, authHeaders, ecrireJeton, type Stockage } from "../../noyau-api/src/index.ts";

export type Espace = "app" | "admin" | "entreprise" | "marketplace";

export interface Config {
  /** Origine du tableau de bord standard, qui porte la page de connexion commune (ex. https://app.zayado.net). */
  urlApp: string;
}

declare global {
  interface Window {
    __ZAYADO_CONFIG__?: Partial<Config>;
  }
}

/** Configuration d'exécution, écrite par le conteneur (config.js) : la même image sert en local et en production. */
export function lireConfig(source: Partial<Config> | undefined = typeof window === "undefined" ? undefined : window.__ZAYADO_CONFIG__): Config {
  const urlApp = (source?.urlApp || "").trim().replace(/\/+$/, "");
  return { urlApp };
}

/** Chemin interne uniquement : « /… », jamais « //hôte », une adresse complète ni un caractère de contrôle. */
export function cheminSur(chemin: string | null | undefined): string {
  const c = (chemin || "/").trim();
  if (!c.startsWith("/") || c.startsWith("//") || c.includes("\\") || /[\u0000-\u001f]/.test(c)) return "/";
  return c.slice(0, 500);
}

/** Adresse sur le tableau de bord standard (liens sortants de l'admin ou de l'entreprise). */
export function urlApp(config: Config, chemin = "/"): string {
  return `${config.urlApp}${cheminSur(chemin)}`;
}

/** Adresse du relais de connexion/transfert sur le domaine principal. */
export function urlConnexion(config: Config, espace: Espace, chemin = "/"): string {
  return `${config.urlApp}/auth/vers/${espace}?chemin=${encodeURIComponent(cheminSur(chemin))}`;
}

/** Lit « #code=…&suite=… » ; null s'il n'y a pas de code. */
export function lireFragment(hash: string): { code: string; suite: string } | null {
  const params = new URLSearchParams((hash || "").replace(/^#/, ""));
  const code = params.get("code");
  if (!code) return null;
  return { code, suite: cheminSur(params.get("suite")) };
}

export type ResultatTransfert =
  | { statut: "aucun" }
  | { statut: "ok"; suite: string; role: string }
  | { statut: "refuse"; message: string };

interface Environnement {
  fetch: typeof fetch;
  stockage?: Stockage | null;
}

function envDefaut(): Environnement {
  return { fetch: (...a) => fetch(...a) };
}

/**
 * Sur /auth/retour : échange le code contre le jeton de CE domaine, puis efface le fragment de l'adresse
 * (historique compris) avant tout autre traitement.
 */
export async function recevoirTransfert(
  hash: string,
  effacerAdresse: () => void,
  env: Environnement = envDefaut(),
): Promise<ResultatTransfert> {
  const lu = lireFragment(hash);
  effacerAdresse();
  if (!lu) return { statut: "aucun" };
  try {
    const r = await env.fetch(`${BASE_API}/auth/transfert/echange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: lu.code }),
      credentials: "same-origin",
    });
    const corps = await r.json().catch(() => ({}));
    if (!r.ok || !corps?.access_token) {
      return { statut: "refuse", message: typeof corps?.detail === "string" ? corps.detail : "Connexion impossible." };
    }
    ecrireJeton(corps.access_token, env.stockage);
    return { statut: "ok", suite: lu.suite, role: String(corps.role || "") };
  } catch {
    return { statut: "refuse", message: "Serveur injoignable. Réessaie dans un instant." };
  }
}

export type EtatEspace = "autorise" | "refuse" | "non_connecte" | "indisponible";

/** Le backend dit si le compte connecté sur ce domaine a droit à l'espace (rôle relu en base). */
export async function verifierEspace(espace: Espace, env: Environnement = envDefaut()): Promise<EtatEspace> {
  const entetes = authHeaders(env.stockage);
  if (!entetes.Authorization) return "non_connecte";
  try {
    const r = await env.fetch(`${BASE_API}/auth/espaces`, { headers: entetes });
    if (r.status === 401) {
      ecrireJeton(null, env.stockage);
      return "non_connecte";
    }
    if (!r.ok) return r.status === 403 ? "refuse" : "indisponible";
    const corps = await r.json();
    return Array.isArray(corps?.autorises) && corps.autorises.includes(espace) ? "autorise" : "refuse";
  } catch {
    return "indisponible";
  }
}

/** Demande au backend l'adresse d'ouverture d'un autre espace (code à usage unique). */
export async function ouvrirEspace(espace: Espace, chemin = "/", env: Environnement = envDefaut()): Promise<string> {
  const r = await env.fetch(`${BASE_API}/auth/transfert`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(env.stockage) },
    body: JSON.stringify({ espace, chemin: cheminSur(chemin) }),
  });
  const corps = await r.json().catch(() => ({}));
  if (!r.ok || typeof corps?.url !== "string") throw new Error(typeof corps?.detail === "string" ? corps.detail : `transfert ${r.status}`);
  return corps.url;
}

/** Déconnexion sur les trois domaines (tous les jetons du compte sont invalidés côté serveur). */
export async function deconnexionGlobale(env: Environnement = envDefaut()): Promise<void> {
  try {
    await env.fetch(`${BASE_API}/auth/deconnexion-globale`, { method: "POST", headers: authHeaders(env.stockage) });
  } catch {
    /* hors ligne : le jeton local est effacé quand même */
  } finally {
    ecrireJeton(null, env.stockage);
  }
}
