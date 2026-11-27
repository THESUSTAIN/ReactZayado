/**
 * Session de l'application d'administration (admin.zayado.net) : s'appuie sur @zayado/noyau-session.
 * Pas de page de connexion ici : la connexion est la page commune du tableau de bord standard.
 */
import { deconnexionGlobale, lireConfig, urlApp, urlConnexion } from "@zayado/noyau-session";

export const config = lireConfig();

/** Lien vers une page du tableau de bord standard (app.zayado.net). */
export const versApp = (chemin = "/") => urlApp(config, chemin);

/** Envoie vers la connexion commune ; retour automatique ici, au même écran, après connexion. */
export function allerSeConnecter(chemin = window.location.pathname + window.location.search): void {
  window.location.assign(urlConnexion(config, "admin", chemin));
}

/** Déconnexion sur les trois domaines, puis page de connexion commune. */
export async function seDeconnecter(): Promise<void> {
  await deconnexionGlobale();
  window.location.assign(versApp("/login"));
}
