import { useEffect, useState, type ReactNode } from "react";
import { verifierEspace, type EtatEspace } from "@zayado/noyau-session";
import { allerSeConnecter, versApp } from "@/session/session";
import { EcranSession } from "@/layout/EcranSession";

/**
 * Entrée de l'administration : le backend confirme que le compte connecté sur CE domaine est administrateur
 * (rôle relu en base). Sinon : connexion commune, ou retour au tableau de bord. Les routes /api/admin/* restent
 * protégées côté serveur, quoi qu'affiche cette garde.
 */
export function GardeAdmin({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<EtatEspace | "verification">("verification");

  useEffect(() => {
    let actif = true;
    verifierEspace("admin").then((e) => {
      if (!actif) return;
      if (e === "non_connecte") allerSeConnecter();
      // Compte non administrateur (décision du serveur) : retour automatique au tableau de bord standard.
      else if (e === "refuse") { setEtat(e); window.location.replace(versApp("/")); }
      else setEtat(e);
    });
    return () => { actif = false; };
  }, []);

  if (etat === "autorise") return <>{children}</>;
  if (etat === "refuse") {
    return (
      <EcranSession titre="Accès réservé aux administrateurs" testid="admin-acces-refuse">
        <p>Ce compte n'a pas accès à la console d'administration.</p>
        <a href={versApp("/")} className="mt-4 inline-flex rounded-full bg-[#DEC2A3] px-5 py-2 text-sm font-semibold text-[#11223f]" data-testid="admin-vers-app">
          Retour au tableau de bord
        </a>
      </EcranSession>
    );
  }
  if (etat === "indisponible") {
    return (
      <EcranSession titre="Serveur momentanément indisponible" testid="admin-indisponible">
        <button onClick={() => window.location.reload()} className="mt-4 rounded-full border border-white/15 px-5 py-2 text-sm">Réessayer</button>
      </EcranSession>
    );
  }
  return <EcranSession titre="Vérification de l'accès…" testid="admin-verification" />;
}
