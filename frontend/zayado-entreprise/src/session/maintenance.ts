// Mode maintenance de Zayado Entreprise (réglé dans Zayado Admin › Paramètres › Mode maintenance, sans redéploiement).
// Logique sans interface, testée dans maintenance.test.ts ; l'écran est dans session/GardeMaintenance.tsx.
//
// Règles : la connexion commune et le retour de session restent accessibles à tous ; après connexion, le SERVEUR vérifie
// le compte en base et dit s'il passe (champ « acces ») ; seule « entreprise » est lue ici (les autres applications ont leur propre état).

export const APPLICATION = "entreprise";
export const EVENEMENT = "zayado:maintenance";
export const INTERVALLE_MS = 20000;

export interface EtatMaintenance { active: boolean; message: string; acces: boolean }

/** Pages toujours ouvertes pendant la maintenance de Zayado Entreprise (connexion commune et retour de session). */
const OUVERTES = ["/login", "/auth/"];
export const cheminOuvert = (chemin: string) =>
  OUVERTES.some((p) => chemin === p || chemin.startsWith(p.endsWith("/") ? p : `${p}/`));

/**
 * Faut-il afficher la page de maintenance ? `acces` est décidé PAR LE SERVEUR après vérification du compte connecté
 * en base (administrateur ou non) : l'interface ne lit jamais le rôle elle-même et n'offre aucun contournement.
 * De toute façon, le serveur refuse lui-même les appels d'un compte non autorisé pendant la maintenance.
 */
export function doitBloquer(etat: EtatMaintenance | null, chemin: string): boolean {
  return !!etat?.active && !etat.acces && !cheminOuvert(chemin);
}

/** État de l'application lu sur /api/public/maintenance, AVEC la session en cours (le serveur calcule « acces »).
 *  null si illisible : on ne bloque jamais sur une erreur. */
export async function lireMaintenance(entetes: Record<string, string> = {}, fetcher: typeof fetch = fetch): Promise<EtatMaintenance | null> {
  try {
    const r = await fetcher("/api/public/maintenance", { cache: "no-store", headers: entetes });
    if (!r.ok) return null;
    const d = await r.json();
    const e = d?.applications?.[APPLICATION];
    return e ? { active: !!e.active, message: String(e.message || ""), acces: e.acces !== false } : null;
  } catch {
    return null;
  }
}

/** Une réponse « 503 maintenance » d'un appel quelconque prévient l'écran tout de suite (sans attendre 20 s). */
let surveillanceInstallee = false;
export function surveillerReponses(): void {
  if (surveillanceInstallee || typeof window === "undefined" || typeof window.fetch !== "function") return;
  surveillanceInstallee = true;
  const original = window.fetch.bind(window);
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const r = await original(...args);
    if (r.status === 503) {
      r.clone().json().then((d) => {
        if (d?.code === "maintenance") window.dispatchEvent(new CustomEvent(EVENEMENT, { detail: { message: d.detail } }));
      }).catch(() => {});
    }
    return r;
  };
}
