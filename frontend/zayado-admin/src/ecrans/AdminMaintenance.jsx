import React, { useEffect, useState } from "react";
import { Wrench, Loader2, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPut, errorMessage } from "@/lib/api";

// Admin › Paramètres › Mode maintenance (demande du 18/12/2026).
// Une bascule par application (Marketplace, Zayado App, Zayado Entreprise), effet immédiat, sans redéploiement.
// Zayado Admin n'a pas de maintenance ; les administrateurs gardent l'accès à toutes les applications ;
// la page de connexion de Zayado App reste ouverte. Chaque changement est inscrit au Journal des actions.

const Carte = ({ children, className = "", ...p }) => (
  <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`} {...p}>{children}</section>
);
const dateFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : null);

function LigneApplication({ a, messageDefaut, origineConfiguree, onMaj }) {
  const [message, setMessage] = useState(a.message || "");
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => { setMessage(a.message || ""); }, [a.message]);

  const regler = async (active) => {
    if (active && !window.confirm(`Activer la maintenance de ${a.nom} ?\nLes utilisateurs (hors administrateurs) verront la page de maintenance immédiatement.`)) return;
    setEnvoi(true);
    try {
      const r = await apiPut(`/admin/maintenance/${a.cle}`, { active, message });
      onMaj(r);
      toast.success(`${a.nom} : maintenance ${active ? "activée" : "désactivée"}.`);
    } catch (e) {
      toast.error(errorMessage(e, "Changement impossible."));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className={`rounded-xl border p-4 ${a.active ? "border-amber-300/40 bg-amber-300/[0.07]" : "border-white/10 bg-white/[0.02]"}`} data-testid={`maintenance-${a.cle}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{a.nom}</p>
          <p className={`text-[12px] ${a.active ? "text-amber-200" : "text-emerald-300"}`} data-testid={`maintenance-${a.cle}-etat`}>
            {a.active ? <><AlertTriangle size={12} className="mr-1 inline" />En maintenance</> : <><CheckCircle2 size={12} className="mr-1 inline" />En service</>}
            {a.maj_le ? <span className="text-offwhite/45"> · modifié le {dateFr(a.maj_le)}</span> : null}
          </p>
        </div>
        <button type="button" role="switch" aria-checked={a.active} disabled={envoi} onClick={() => regler(!a.active)}
          data-testid={`maintenance-${a.cle}-bascule`}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 ${a.active ? "bg-emerald-400 text-[#0B1428]" : "bg-amber-400 text-[#0B1428]"}`}>
          {envoi ? <Loader2 size={14} className="animate-spin" /> : <Wrench size={14} />}
          {a.active ? "Désactiver la maintenance" : "Activer la maintenance"}
        </button>
      </div>
      <label className="mt-3 block text-[12px] text-offwhite/60">
        Message affiché (facultatif)
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={2} placeholder={messageDefaut}
          data-testid={`maintenance-${a.cle}-message`}
          className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-offwhite placeholder:text-offwhite/35 focus:border-[#DEC2A3]/60 focus:outline-none" />
      </label>
      {a.active && message !== (a.message || "") && (
        <button type="button" onClick={() => regler(true)} disabled={envoi} className="mt-2 text-[12px] font-semibold text-[#DEC2A3] underline">Mettre à jour le message</button>
      )}
      {!origineConfiguree && (
        <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-offwhite/50"><Info size={12} className="mt-0.5 shrink-0" />
          Adresse de cette application non configurée sur le serveur (variable URL_ESPACE_* sur Railway) : la page de maintenance s'affiche
          bien dans l'application, mais le serveur ne peut pas bloquer ses appels directs.</p>
      )}
    </div>
  );
}

export default function AdminMaintenance() {
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(false);
  const charger = () => apiGet("/admin/maintenance").then((x) => { setD(x); setErreur(false); }).catch(() => setErreur(true));
  useEffect(() => { charger(); }, []);

  if (erreur) return <Carte><p className="text-sm text-red-400">Réglages de maintenance indisponibles. <button className="underline" onClick={charger}>Réessayer</button></p></Carte>;
  if (!d) return <Carte><p className="text-sm text-offwhite/50">Chargement…</p></Carte>;
  const maj = (r) => setD((x) => ({ ...x, applications: x.applications.map((a) => (a.cle === r.cle ? { ...a, ...r } : a)) }));
  return (
    <Carte data-testid="admin-maintenance">
      <h3 className="flex items-center gap-2 font-display text-base font-semibold"><Wrench size={16} /> Mode maintenance</h3>
      <p className="mt-1 text-sm text-offwhite/60">
        Chaque application se met en maintenance indépendamment, immédiatement et sans redéploiement. Zayado Admin reste
        toujours accessible ; les administrateurs gardent un accès normal à toutes les applications ; la page de connexion
        de Zayado App reste ouverte. Aucune donnée n'est modifiée.
      </p>
      <div className="mt-4 space-y-3">
        {d.applications.map((a) => (
          <LigneApplication key={a.cle} a={a} messageDefaut={d.message_defaut} origineConfiguree={d.origines_configurees?.[a.cle] !== false} onMaj={maj} />
        ))}
      </div>
    </Carte>
  );
}
