import { useEffect, useState, type ReactNode } from "react";
import { verifierEspace, type EtatEspace } from "@zayado/noyau-session";
import { allerSeConnecter, versApp } from "@/session/session";
import { EcranSession } from "@/layout/EcranSession";

/**
 * Entrée de l'application Entreprise : le backend confirme que le compte connecté sur CE domaine a droit à l'espace
 * (compte réel, non suspendu). Les droits fins (patron, salarié, modules Pro) restent vérifiés par chaque route du
 * backend, comme dans Zayado Standard & Pro.
 */
export function GardeEntreprise({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<EtatEspace | "verification">("verification");

  useEffect(() => {
    let actif = true;
    verifierEspace("entreprise").then((e) => {
      if (!actif) return;
      if (e === "non_connecte") allerSeConnecter();
      else if (e === "refuse") { setEtat(e); window.location.replace(versApp("/")); }
      else setEtat(e);
    });
    return () => { actif = false; };
  }, []);

  if (etat === "autorise") return <>{children}</>;
  if (etat === "indisponible") {
    return (
      <EcranSession titre="Serveur momentanément indisponible" testid="entreprise-indisponible">
        <button onClick={() => window.location.reload()} className="mt-4 rounded-full border border-white/15 px-5 py-2 text-sm">Réessayer</button>
      </EcranSession>
    );
  }
  return <EcranSession titre={etat === "refuse" ? "Retour au tableau de bord…" : "Ouverture de l'espace entreprise…"} testid="entreprise-verification" />;
}
