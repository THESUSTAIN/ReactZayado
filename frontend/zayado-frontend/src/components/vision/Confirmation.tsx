import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Fenêtre de confirmation aux couleurs de Zayado, à la place de la fenêtre grise du navigateur (PLA-07). */
export function Confirmation({
  ouvert, titre, texte, libelle = "Confirmer", danger = false, onConfirmer, onAnnuler, testId = "confirmation",
}: {
  ouvert: boolean;
  titre: string;
  texte?: string;
  libelle?: string;
  danger?: boolean;
  onConfirmer: () => void;
  onAnnuler: () => void;
  testId?: string;
}) {
  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) onAnnuler(); }}>
      <DialogContent className="border-white/10 bg-[#101c3d] text-[#eceff7] sm:max-w-sm" data-testid={testId}>
        <DialogHeader>
          <DialogTitle className="titre-serif text-lg">{titre}</DialogTitle>
          {texte ? <DialogDescription className="text-[#a8b6d1]">{texte}</DialogDescription> : null}
        </DialogHeader>
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onAnnuler} className="btn-secondaire" data-testid={`${testId}-annuler`}>Annuler</button>
          <button type="button" onClick={onConfirmer} data-testid={`${testId}-ok`}
            className={danger ? "inline-flex items-center rounded-full bg-[#c2473a] px-4 py-2 text-sm font-semibold text-white" : "btn-principal"}>
            {libelle}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
