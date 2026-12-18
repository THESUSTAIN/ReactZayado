import React, { useState } from "react";
import { toast } from "sonner";
import { History, Loader2, RotateCcw, X } from "lucide-react";
import { fetchHistoriqueBoard, restaurerVersionBoard } from "@/zy/lib/kairosApi";

// Versions précédentes d'un board (audit du 10/12/2026, VIS-02).
// Le serveur garde l'état d'un board avant chaque suppression de cartes (30 versions) :
// ici l'utilisateur les voit et en restaure une. La restauration se défait (l'état actuel est gardé).
const RAISONS = {
  suppression: "Avant une suppression de cartes",
  vidage: "Avant que le board soit vidé",
  periodique: "Sauvegarde automatique",
  avant_restauration: "Avant une restauration",
  board_supprime: "Avant la suppression du board",
};

const dateFr = (iso) => {
  try { return new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }); } catch { return iso; }
};

export function VersionsBoard({ boardKey, onRestaure }) {
  const [ouvert, setOuvert] = useState(false);
  const [versions, setVersions] = useState(null);
  const [erreur, setErreur] = useState(false);
  const [enCours, setEnCours] = useState(null);

  const charger = async () => {
    setVersions(null); setErreur(false);
    try { setVersions((await fetchHistoriqueBoard(boardKey)).versions || []); } catch { setErreur(true); }
  };
  const ouvrir = () => { setOuvert(true); charger(); };

  const restaurer = async (v) => {
    if (!window.confirm(`Remettre ce board dans son état du ${dateFr(v.date)} (${v.nb} élément${v.nb > 1 ? "s" : ""}) ?\nL'état actuel sera gardé dans les versions.`)) return;
    setEnCours(v.id);
    try {
      await restaurerVersionBoard(boardKey, v.id);
      toast.success("Board restauré.");
      setOuvert(false);
      onRestaure?.();
    } catch { toast.error("Restauration impossible pour le moment. Rien n'a été modifié."); }
    finally { setEnCours(null); }
  };

  return (
    <>
      <button type="button" onClick={ouvrir} title="Versions précédentes" aria-label="Versions précédentes du board"
        data-testid="vision-versions" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10">
        <History size={15} />
      </button>
      {ouvert && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Versions précédentes"
          onClick={() => setOuvert(false)}>
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0F1A33] p-5 text-offwhite shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">Versions précédentes</h2>
              <button type="button" onClick={() => setOuvert(false)} aria-label="Fermer" className="rounded-full p-1 hover:bg-white/10"><X size={16} /></button>
            </div>
            <p className="mb-3 text-[12.5px] text-offwhite/65">Zayado garde l'état de ton board avant chaque suppression de cartes (30 dernières versions).</p>
            {erreur ? (
              <p className="text-sm text-red-300" data-testid="vision-versions-erreur">Impossible de lire les versions pour le moment. <button className="underline" onClick={charger}>Réessayer</button></p>
            ) : versions === null ? (
              <p className="flex items-center gap-2 text-sm"><Loader2 size={14} className="animate-spin" /> Chargement…</p>
            ) : versions.length === 0 ? (
              <p className="text-sm text-offwhite/70" data-testid="vision-versions-vide">Aucune version gardée pour ce board pour l'instant.</p>
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto" data-testid="vision-versions-liste">
                {versions.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium">{dateFr(v.date)}</p>
                      <p className="text-[12px] text-offwhite/60">{RAISONS[v.raison] || "Version"} · {v.nb} élément{v.nb > 1 ? "s" : ""}{v.par_moi ? "" : " · modifié par un collaborateur"}</p>
                    </div>
                    <button type="button" onClick={() => restaurer(v)} disabled={!!enCours} data-testid={`vision-versions-restaurer-${v.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#0F1A33] disabled:opacity-60">
                      {enCours === v.id ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />} Restaurer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
