/**
 * Ancienne adresse de l'administration (app.zayado.net/admin) : console d'origine tant que l'espace « admin »
 * n'est pas basculé côté serveur (BASCULE_ESPACES), puis renvoi vers admin.zayado.net (voir AncienEspace).
 * Un compte non administrateur est renvoyé vers le tableau de bord par le relais de session.
 */
import type { ReactNode } from "react";
import AncienEspace from "@/pages/auth/AncienEspace";

export default function AncienneAdmin({ children }: { children: ReactNode }) {
  return <AncienEspace espace="admin">{children}</AncienEspace>;
}
