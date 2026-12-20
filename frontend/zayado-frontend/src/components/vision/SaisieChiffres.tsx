import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiPost, errorMessage } from "@/lib/api";
import type { PilotageVue } from "@/types/pilotage";

/**
 * CHI-04 / VIS-23 (tests du 10/12, retest du 19/12/2026) : saisir son chiffre d'affaires à la main, sans fichier
 * comptable. La saisie est rangée comme un import « Saisie manuelle » (même calcul du point mort, retrait possible).
 */
const moisCourant = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const CHAMP = "w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-sm text-[#eceff7] outline-none placeholder:text-[#7f90b0] focus:border-[#F4EFE6]/60 chiffre";
const nombre = (v: string) => (v.trim() === "" ? 0 : Number(v.replace(/\s/g, "").replace(",", ".")));

export function SaisieChiffres({ ouvert, onFermer }: { ouvert: boolean; onFermer: () => void }) {
  const qc = useQueryClient();
  const [mois, setMois] = useState(moisCourant());
  const [ca, setCa] = useState("");
  const [fixes, setFixes] = useState("");
  const [variables, setVariables] = useState("");
  const [ventes, setVentes] = useState("");
  const [treso, setTreso] = useState("");

  const valeurs = [ca, fixes, variables, ventes].map(nombre);
  const valide = /^\d{4}-\d{2}$/.test(mois) && ca.trim() !== "" && valeurs.every((v) => Number.isFinite(v) && v >= 0)
    && (treso.trim() === "" || Number.isFinite(nombre(treso)));

  const envoyer = useMutation({
    mutationFn: () => apiPost<PilotageVue>("/copilote/pilotage/saisie", {
      mois, revenus: nombre(ca), charges_fixes: nombre(fixes), charges_variables: nombre(variables),
      ventes: Math.round(nombre(ventes)), tresorerie: treso.trim() === "" ? null : nombre(treso),
    }),
    onSuccess: () => {
      toast.success("Chiffres du mois enregistrés");
      qc.invalidateQueries({ queryKey: ["pilotage"] });
      qc.invalidateQueries({ queryKey: ["vision"] });
      onFermer();
    },
    onError: (e) => toast.error(errorMessage(e, "Chiffres non enregistrés")),
  });

  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) onFermer(); }}>
      <DialogContent className="border-white/10 bg-[#101c3d] text-[#eceff7] sm:max-w-md" data-testid="pilotage-saisie">
        <DialogHeader>
          <DialogTitle className="titre-serif text-xl">Saisir mes chiffres à la main</DialogTitle>
          <DialogDescription className="text-[#a8b6d1]">
            Pas de fichier comptable ? Indique ce que tu as encaissé et dépensé sur un mois. Tu pourras importer un fichier plus tard.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valide) envoyer.mutate(); }}>
          <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Mois
            <input type="month" value={mois} onChange={(e) => setMois(e.target.value)} className={CHAMP} data-testid="pilotage-saisie-mois" required />
          </label>
          <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Chiffre d'affaires encaissé (€)
            <input inputMode="decimal" value={ca} onChange={(e) => setCa(e.target.value)} placeholder="Ex. 4 200" className={CHAMP} data-testid="pilotage-saisie-ca" required />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Charges fixes (€)
              <input inputMode="decimal" value={fixes} onChange={(e) => setFixes(e.target.value)} placeholder="Loyer, abonnements…" className={CHAMP} data-testid="pilotage-saisie-fixes" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Charges variables (€)
              <input inputMode="decimal" value={variables} onChange={(e) => setVariables(e.target.value)} placeholder="Achats, commissions…" className={CHAMP} data-testid="pilotage-saisie-variables" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Nombre de ventes
              <input inputMode="numeric" value={ventes} onChange={(e) => setVentes(e.target.value)} placeholder="Ex. 6" className={CHAMP} data-testid="pilotage-saisie-ventes" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Trésorerie (facultatif)
              <input inputMode="decimal" value={treso} onChange={(e) => setTreso(e.target.value)} placeholder="Solde du compte" className={CHAMP} data-testid="pilotage-saisie-treso" />
            </label>
          </div>
          <p className="text-xs text-[#9fb0cf]">Le nombre de ventes sert à calculer ton panier moyen et le nombre de clients qu'il te faut.</p>
          <button type="submit" disabled={!valide || envoyer.isPending} className="btn-principal self-start" data-testid="pilotage-saisie-valider">
            {envoyer.isPending ? "Enregistrement…" : "Enregistrer"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
