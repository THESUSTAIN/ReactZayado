import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Circle, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiDelete, apiGet, apiPut, errorMessage } from "@/lib/api";
import type { Coordonnees, FicheProspect as Fiche } from "@/types/radar";

/**
 * Fiche d'un prospect du Radar (RAD-19, tests du 10/12 et retest du 19/12/2026) : coordonnées, notes, actions
 * liées et suppression. La suppression demande une double confirmation : on ouvre l'étape « Supprimer », puis on
 * retape le nom exact du prospect. Le serveur vérifie aussi ce nom : l'écran seul ne suffit pas.
 */
const VIDE: Coordonnees = { contact: "", email: "", telephone: "", site: "", adresse: "" };
const CHAMPS: [keyof Coordonnees, string, string][] = [
  ["contact", "Personne à contacter", "Ex. Paul Martin, gérant"],
  ["email", "E-mail", "paul@exemple.fr"],
  ["telephone", "Téléphone", "06 00 00 00 00"],
  ["site", "Site web", "https://…"],
  ["adresse", "Adresse", "Rue, ville"],
];
const CHAMP = "w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-sm text-[#eceff7] outline-none placeholder:text-[#7f90b0] focus:border-[#F4EFE6]/60";

export function FicheProspect({ id, onFermer }: { id: string | null; onFermer: () => void }) {
  const qc = useQueryClient();
  const fiche = useQuery({
    queryKey: ["radar", "fiche", id],
    queryFn: () => apiGet<Fiche>(`/copilote/radar/prospects/${id}/fiche`),
    enabled: !!id,
  });
  const [coord, setCoord] = useState<Coordonnees>(VIDE);
  const [notes, setNotes] = useState("");
  const [etapeSuppr, setEtapeSuppr] = useState(false);
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    if (fiche.data) {
      setCoord({ ...VIDE, ...fiche.data.coordonnees });
      setNotes(fiche.data.notes || "");
    }
  }, [fiche.data]);
  useEffect(() => { setEtapeSuppr(false); setConfirmation(""); }, [id]);

  const rafraichir = () => qc.invalidateQueries({ queryKey: ["radar"] });
  const enregistrer = useMutation({
    mutationFn: () => apiPut<Fiche>(`/copilote/radar/prospects/${id}/fiche`, { coordonnees: coord, notes }),
    onSuccess: () => { toast.success("Fiche enregistrée"); rafraichir(); },
    onError: (e) => toast.error(errorMessage(e, "Fiche non enregistrée")),
  });
  const supprimer = useMutation({
    mutationFn: () => apiDelete<{ actions_retirees: number }>(`/copilote/radar/prospects/${id}`, { confirmation }),
    onSuccess: (r) => {
      toast.success("Prospect supprimé", {
        description: r.actions_retirees ? `${r.actions_retirees} action${r.actions_retirees > 1 ? "s" : ""} à faire retirée${r.actions_retirees > 1 ? "s" : ""} du Plan.` : undefined,
      });
      rafraichir();
      qc.invalidateQueries({ queryKey: ["plan"] });
      onFermer();
    },
    onError: (e) => toast.error(errorMessage(e, "Suppression impossible")),
  });

  const nom = fiche.data?.nom ?? "";
  const nomOk = !!nom && confirmation.trim().replace(/\s+/g, " ").toLowerCase() === nom.trim().replace(/\s+/g, " ").toLowerCase();

  return (
    <Dialog open={!!id} onOpenChange={(o) => { if (!o) onFermer(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-white/10 bg-[#101c3d] text-[#eceff7] sm:max-w-lg" data-testid="fiche-prospect">
        <DialogHeader>
          <DialogTitle className="titre-serif text-xl">{nom || "Prospect"}</DialogTitle>
          <DialogDescription className="text-[#a8b6d1]">
            {fiche.data ? `Source : ${fiche.data.source || "—"} · mis à jour le ${fiche.data.maj || "—"}` : "Chargement…"}
          </DialogDescription>
        </DialogHeader>

        {fiche.isError ? <p className="text-sm text-[#f3b0a8]">Fiche indisponible pour l'instant. Réessaie dans un moment.</p> : null}

        {fiche.data ? (
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); enregistrer.mutate(); }}>
            {CHAMPS.map(([k, libelle, aide]) => (
              <label key={k} className="flex flex-col gap-1 text-xs text-[#a8b6d1]">
                {libelle}
                <input value={coord[k]} onChange={(e) => setCoord((c) => ({ ...c, [k]: e.target.value }))} placeholder={aide}
                  className={CHAMP} data-testid={`fiche-prospect-${k}`} type={k === "email" ? "email" : k === "telephone" ? "tel" : "text"} />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">
              Notes
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} maxLength={4000}
                placeholder="Ce que tu sais de lui, ce qui a été dit, quand rappeler…" className={CHAMP} data-testid="fiche-prospect-notes" />
            </label>
            <button type="submit" disabled={enregistrer.isPending} className="btn-principal self-start" data-testid="fiche-prospect-enregistrer">
              {enregistrer.isPending ? "Enregistrement…" : "Enregistrer la fiche"}
            </button>

            {fiche.data.actions.length ? (
              <div className="mt-2 border-t border-white/10 pt-3">
                <p className="etiquette-carte">Actions dans ton Plan</p>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {fiche.data.actions.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 text-sm">
                      {a.fait ? <CheckCircle2 className="size-4 text-emerald-300" /> : <Circle className="size-4 text-[#9fb0cf]" />}
                      <span className={a.fait ? "text-[#9fb0cf] line-through" : ""}>{a.titre}</span>
                      {a.echeance ? <span className="ml-auto text-xs text-[#9fb0cf]">{a.echeance}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </form>
        ) : null}

        {fiche.data ? (
          <div className="mt-2 border-t border-white/10 pt-3" data-testid="fiche-prospect-zone-suppression">
            {!etapeSuppr ? (
              <button type="button" onClick={() => setEtapeSuppr(true)} data-testid="fiche-prospect-supprimer"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#f3b0a8] hover:text-[#ffd0c9]">
                <Trash2 className="size-4" /> Supprimer ce prospect
              </button>
            ) : (
              <div className="flex flex-col gap-2 rounded-xl border border-[#f3b0a8]/30 bg-[#f3b0a8]/[0.06] p-3">
                <p className="text-sm">
                  La suppression est <strong>définitive</strong> : la fiche, ses coordonnées et ses notes seront effacées, et ses actions
                  non faites quitteront ton Plan. Pour confirmer, tape le nom du prospect : <strong>{nom}</strong>
                </p>
                <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder={nom} aria-label="Nom du prospect à retaper"
                  className={CHAMP} data-testid="fiche-prospect-confirmation" autoComplete="off" />
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={!nomOk || supprimer.isPending} onClick={() => supprimer.mutate()} data-testid="fiche-prospect-confirmer"
                    className="inline-flex items-center gap-2 rounded-full bg-[#c2473a] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
                    <Trash2 className="size-4" /> {supprimer.isPending ? "Suppression…" : "Supprimer définitivement"}
                  </button>
                  <button type="button" onClick={() => { setEtapeSuppr(false); setConfirmation(""); }} className="btn-secondaire">Annuler</button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
