import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { authHeaders } from "@zayado/noyau-api";
import { EVENEMENT, INTERVALLE_MS, doitBloquer, lireMaintenance, surveillerReponses, type EtatMaintenance } from "@/session/maintenance";

/** Page de maintenance de Zayado Entreprise. La connexion reste ouverte ; le serveur décide ensuite qui passe (« acces »). */
export function GardeMaintenance({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [etat, setEtat] = useState<EtatMaintenance | null>(null);

  const relire = useCallback(() => { lireMaintenance(authHeaders()).then((e) => { if (e) setEtat(e); }); }, []);

  useEffect(() => {
    surveillerReponses();
    relire();
    const id = window.setInterval(() => { if (document.visibilityState === "visible") relire(); }, INTERVALLE_MS);
    const surEvenement = () => relire();
    const surRetour = () => { if (document.visibilityState === "visible") relire(); };
    window.addEventListener(EVENEMENT, surEvenement);
    document.addEventListener("visibilitychange", surRetour);
    return () => { window.clearInterval(id); window.removeEventListener(EVENEMENT, surEvenement); document.removeEventListener("visibilitychange", surRetour); };
  }, [relire]);
  // Après une connexion (ou un changement de page), on redemande au serveur : il reconnaît alors le compte.
  useEffect(() => { relire(); }, [pathname, relire]);

  if (doitBloquer(etat, pathname)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1428] p-6 text-[#F5F1E8]" role="main" data-testid="maintenance-entreprise">
        <div className="max-w-md text-center">
          <p className="text-[13px] font-semibold uppercase tracking-[0.18em] text-[#DEC2A3]">Zayado</p>
          <h1 className="mt-3 text-2xl font-bold">Maintenance en cours</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#F5F1E8]/75" data-testid="maintenance-message">{etat?.message}</p>
          <p className="mt-6 text-[13px] text-[#F5F1E8]/55">Tes données sont en sécurité. Cette page se met à jour toute seule.</p>
          <a href="/login" className="mt-6 inline-block text-[13px] font-semibold text-[#DEC2A3] underline">Se connecter</a>
        </div>
      </div>
    );
  }
  return (
    <>
      {etat?.active && etat.acces ? (
        <div className="fixed inset-x-0 top-0 z-[100] bg-amber-400 px-3 py-1 text-center text-[12px] font-semibold text-[#0B1428]" data-testid="maintenance-bandeau-admin">
          Mode maintenance actif sur Zayado Entreprise : les clients voient la page de maintenance. Ton compte garde l'accès (droits vérifiés par le serveur).
        </div>
      ) : null}
      {children}
    </>
  );
}
