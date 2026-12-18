// Mode maintenance de Zayado Entreprise (réglé dans Zayado Admin › Paramètres › Mode maintenance, sans redéploiement).
// Logique sans interface, testée dans maintenance.test.ts ; l'écran est dans session/GardeMaintenance.tsx.
//
// Règles : les administrateurs gardent un accès normal ; le retour de session et l'envoi vers la connexion commune
// restent ouverts ; seule « entreprise » est lue ici (les autres applications ont leur propre état).

export const APPLICATION = "entreprise";
export const EVENEMENT = "zayado:maintenance";
export const INTERVALLE_MS = 20000;

export interface EtatMaintenance { active: boolean; message: string }

/** Pages toujours ouvertes pendant la maintenance de Zayado Entreprise (connexion commune et retour de session). */
const OUVERTES = ["/login", "/auth/"];
export const cheminOuvert = (chemin: string) =>
  OUVERTES.some((p) => chemin === p || chemin.startsWith(p.endsWith("/") ? p : `${p}/`));

/** Rôle lu dans le jeton de session (affichage seulement : le serveur revérifie chaque appel). */
export function roleDuJeton(jeton: string | null | undefined): string | null {
  if (!jeton) return null;
  try {
    const morceau = jeton.split(".")[1];
    if (!morceau) return null;
    const json = atob(morceau.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(morceau.length / 4) * 4, "="));
    const role = JSON.parse(json)?.role;
    return typeof role === "string" ? role : null;
  } catch {
    return null;
  }
}

/** Faut-il afficher la page de maintenance ? */
export function doitBloquer(etat: EtatMaintenance | null, chemin: string, role: string | null): boolean {
  return !!etat?.active && role !== "admin" && !cheminOuvert(chemin);
}

/** État de « entreprise » lu sur /api/public/maintenance ; null si illisible (on ne bloque jamais sur une erreur). */
export async function lireMaintenance(fetcher: typeof fetch = fetch): Promise<EtatMaintenance | null> {
  try {
    const r = await fetcher("/api/public/maintenance", { cache: "no-store" });
    if (!r.ok) return null;
    const d = await r.json();
    const e = d?.applications?.[APPLICATION];
    return e ? { active: !!e.active, message: String(e.message || "") } : null;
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
