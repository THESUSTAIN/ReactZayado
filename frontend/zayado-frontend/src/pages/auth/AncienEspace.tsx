/**
 * Anciennes adresses d'un espace devenu application indépendante (/admin → admin.zayado.net/ ;
 * /entreprise… → entreprise.zayado.net/…, espace servi à la racine du domaine). Tant que le backend n'a pas basculé l'espace (BASCULE_ESPACES), la page
 * d'origine s'affiche comme avant. Après la bascule, l'adresse — et donc tous les raccourcis, notifications et liens
 * qui y mènent — renvoie vers le domaine de l'espace :
 *   - compte connecté ici : par le relais de session (droit vérifié par le serveur, sans nouvelle connexion) ;
 *   - sans session (invitation d'équipe, lien d'e-mail) : directement ; l'application cible gère la connexion.
 * Retour arrière : retirer l'espace de BASCULE_ESPACES.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { TOKEN_KEY } from "@/lib/api";

type Espace = "admin" | "entreprise";
type Etat = { statut: "verification" } | { statut: "origine" } | { statut: "bascule"; url: string };

/** Chemin dans l'application cible : les deux applications servent leur espace à la racine du domaine
 *  (/admin → admin.zayado.net/ ; /entreprise?vue=… → entreprise.zayado.net/?vue=… ; /entreprise/rejoindre → /rejoindre). */
function cheminCible(espace: Espace, pathname: string, search: string, hash: string): string {
  const chemin = espace === "admin" ? "/" : pathname.replace(/^\/entreprise/, "") || "/";
  return chemin + search + hash;
}

export default function AncienEspace({ espace, children }: { espace: Espace; children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const [etat, setEtat] = useState<Etat>({ statut: "verification" });

  useEffect(() => {
    let actif = true;
    fetch("/api/auth/espaces/publics")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!actif) return;
        const url = d?.espaces?.[espace];
        setEtat(Array.isArray(d?.bascule) && d.bascule.includes(espace) && typeof url === "string" ? { statut: "bascule", url } : { statut: "origine" });
      })
      // En cas de doute (serveur ancien, panne) : comportement d'origine.
      .catch(() => { if (actif) setEtat({ statut: "origine" }); });
    return () => { actif = false; };
  }, [espace]);

  let connecte = false;
  try { connecte = !!localStorage.getItem(TOKEN_KEY); } catch { /* stockage indisponible */ }
  const chemin = cheminCible(espace, pathname, search, hash);
  const direct = etat.statut === "bascule" && !connecte ? etat.url + chemin : null;
  useEffect(() => { if (direct) window.location.replace(direct); }, [direct]);

  if (etat.statut === "verification" || direct) return null;
  if (etat.statut === "bascule") return <Navigate to={`/auth/vers/${espace}?chemin=${encodeURIComponent(chemin)}`} replace />;
  return <>{children}</>;
}
