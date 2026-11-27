/**
 * Session de l'application Entreprise (entreprise.zayado.net) : s'appuie sur @zayado/noyau-session.
 * Pas de page de connexion ici : la connexion est la page commune de Zayado Standard & Pro.
 */
import { deconnexionGlobale, lireConfig, urlApp, urlConnexion } from "@zayado/noyau-session";

export const config = lireConfig();

/** Lien vers une page de Zayado Standard & Pro (app.zayado.net). */
export const versApp = (chemin = "/") => urlApp(config, chemin);

/** Connexion commune, puis retour automatique ici, au même écran. */
export function allerSeConnecter(chemin = window.location.pathname + window.location.search): void {
  window.location.assign(urlConnexion(config, "entreprise", chemin));
}

/** Déconnexion sur les trois domaines, puis page de connexion commune. */
export async function seDeconnecter(): Promise<void> {
  await deconnexionGlobale();
  window.location.assign(versApp("/login"));
}
