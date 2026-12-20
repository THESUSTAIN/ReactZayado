import { useProfil } from "@/zayado/api";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  MessageCircle,
  CalendarClock,
  MoreHorizontal,
  PencilLine,
  Plus,
  Repeat,
  Target,
  Trash2,
} from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { Carte, PastilleIcone } from "@/components/vision/atomes";
import { BarreHaute, OngletsMobile, Rail } from "@/components/vision/chrome";
import { EnTetePage, MotMain } from "@/components/vision/EnTete";
import { Confirmation } from "@/components/vision/Confirmation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ActionFaiteOut } from "@/types/vision";
import type { ActionPlan, ObjectifPlan, PlanVue, ProcessusPlan, SupprimeOut } from "@/types/plan";

const CLE = ["plan", "vue"] as const;

export default function PlanActionPage() {
  const profil = useProfil();
  const qc = useQueryClient();
  const [saisie, setSaisie] = useState("");
  const [voirMasquees, setVoirMasquees] = useState(false);
  const [aRetirer, setARetirer] = useState<ActionPlan | null>(null);       // PLA-07 : confirmation Zayado
  const [aModifier, setAModifier] = useState<ActionPlan | null>(null);     // PLA-06 : modifier / reporter
  const [ajoutObjectif, setAjoutObjectif] = useState(false);               // PLA-09
  const [objectifOuvert, setObjectifOuvert] = useState<ObjectifPlan | null>(null);
  const [ajoutProcessus, setAjoutProcessus] = useState(false);             // PLA-10

  const { data, isError } = useQuery({
    queryKey: CLE,
    queryFn: () => apiGet<PlanVue>("/copilote/plan-action/vue"),
  });

  const rafraichir = () => {
    qc.invalidateQueries({ queryKey: ["plan"] });
    qc.invalidateQueries({ queryKey: ["vision"] });
  };

  // PLA-05 : la case change tout de suite (mise à jour optimiste), le serveur confirme ensuite.
  const terminer = useMutation({
    mutationFn: (id: string) => apiPatch<ActionFaiteOut>(`/copilote/plan-action/${id}/fait`),
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: CLE });
      const avant = qc.getQueryData<PlanVue>(CLE);
      if (avant) qc.setQueryData<PlanVue>(CLE, { ...avant, actions: avant.actions.map((a) => (a.id === id ? { ...a, fait: !a.fait } : a)) });
      return { avant };
    },
    onError: (_e, _id, ctx) => { if (ctx?.avant) qc.setQueryData(CLE, ctx.avant); toast.error("Action non mise à jour — réessaie."); },
    onSettled: rafraichir,
  });

  const ajouter = useMutation({
    mutationFn: (titre: string) => apiPost<ActionPlan>("/copilote/plan-action/actions", { titre }),
    onSuccess: () => {
      setSaisie("");
      toast.success("Ajouté au plan");
      rafraichir();
    },
    onError: () => toast.error("Ajout impossible"),
  });

  const supprimer = useMutation({
    mutationFn: (id: string) => apiDelete<SupprimeOut>(`/copilote/plan-action/actions/${id}`),
    onSuccess: () => {
      toast("Action retirée du plan");
      rafraichir();
    },
    onError: () => toast.error("Retrait impossible pour le moment."),
  });
  const retirer = (id: string) => setARetirer(actions.find((a) => a.id === id) ?? null);
  const modifier = useMutation({
    mutationFn: (v: { id: string; titre?: string; echeance_le?: string }) =>
      apiPatch<ActionPlan>(`/copilote/plan-action/actions/${v.id}`, { titre: v.titre, echeance_le: v.echeance_le }),
    onSuccess: () => { toast.success("Action mise à jour"); setAModifier(null); rafraichir(); },
    onError: (e) => toast.error(errorMessage(e, "Modification impossible")),
  });


  const basculerProcessus = useMutation({
    mutationFn: (id: string) => apiPost<ProcessusPlan>(`/copilote/plan-action/processus/${id}/basculer`),
    onSuccess: rafraichir,
  });

  const actions = data?.actions ?? [];
  const priorite = actions.find((a) => a.priorite && !a.fait);
  const visibles = actions.filter((a) => !a.fait && !a.priorite && (voirMasquees || !a.masquee));
  const faites = actions.filter((a) => a.fait);

  return (
    <div className="fond-nuit min-h-dvh text-[#eceff7]">
      <Rail />
      <OngletsMobile />

      <div className="mx-auto w-full max-w-[1400px] px-4 pb-28 sm:px-6 lg:pb-12 lg:pl-[120px] lg:pr-8">
        <BarreHaute prenom={profil.data?.prenom ?? ""} offre={profil.data?.offre ?? ""} />

        <EnTetePage
          testId="plan"
          titre={<>Ton <MotMain>plan</MotMain></>}
          phrase="Ta seule liste de choses à faire. Les idées restent sur ta Vision tant que tu ne les envoies pas ici."
          aide={<>
            <p><strong>Actions</strong> : ce que tu fais, une case à cocher. <strong>Objectifs</strong> : où tu vas (posés par tes chiffres, ou ajoutés à la main). <strong>Processus</strong> : ce que tu refais chaque semaine.</p>
            <p>Les jours de petite énergie, Zayado garde les actions en trop pour plus tard : rien n'est supprimé.</p>
          </>}
          actions={
            // AUT-10 : « Importer une source » n'était accessible que par la recherche.
            <Link to="/app/sources" className="btn-secondaire" data-testid="plan-importer-source">Transformer mes notes</Link>
          }
        />

        {isError ? (
          <Carte className="mt-6 p-5" testId="plan-indisponible">
            <p className="text-sm text-[#a8b6d1]">Le plan n'est pas joignable pour le moment.</p>
          </Carte>
        ) : null}

        {/* La capacité du jour, annoncée franchement : elle range, elle ne supprime pas */}
        {data ? (
          <Carte
            haut
            className="anim-monte mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:p-5"
            testId="plan-capacite"
          >
            <div className="min-w-0">
              <p className="etiquette-carte">Aujourd'hui</p>
              <p className="titre-carte mt-1.5" data-testid="plan-capacite-phrase">
                {data.capacite.libelle_energie
                  ? `${data.capacite.libelle_energie} : ${data.capacite.actions_possibles} action${
                      data.capacite.actions_possibles > 1 ? "s" : ""
                    } aujourd'hui`
                  : "Fais ton check-in : le plan s'ajuste à ton énergie"}
              </p>
              <p className="etiquette mt-1 text-[#a8b6d1]">
                {data.capacite.actions_masquees > 0
                  ? `${data.capacite.actions_masquees} action${
                      data.capacite.actions_masquees > 1 ? "s" : ""
                    } gardée${data.capacite.actions_masquees > 1 ? "s" : ""} pour plus tard (rien n'est supprimé)`
                  : actions.some((a) => !a.fait)
                    ? "Tout ce qui est ouvert tient dans ta journée"
                    : "Aucune action ouverte pour l'instant"}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-3">
              {data.capacite.pourcentage > 0 ? (
                <span className="chiffre text-2xl font-semibold">{data.capacite.pourcentage} %</span>
              ) : null}
              {data.capacite.actions_masquees > 0 || voirMasquees ? (
                <button
                  type="button"
                  onClick={() => setVoirMasquees((v) => !v)}
                  data-testid="plan-voir-masquees"
                  className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm transition-colors hover:bg-white/5"
                >
                  {voirMasquees ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  {voirMasquees ? "Masquer" : "Tout voir"}
                </button>
              ) : null}
            </div>
          </Carte>
        ) : null}

        {data ? (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.5fr_1fr]" data-testid="plan-colonnes">
            {/* Objectifs */}
            <Carte className="order-2 p-4 sm:p-5 lg:order-none" testId="plan-colonne-objectifs">
              <div className="mb-3 flex items-center gap-3">
                <PastilleIcone>
                  <Target className="size-4" />
                </PastilleIcone>
                <h2 className="etiquette-carte">Objectifs</h2>
                <span className="chiffre ml-auto text-sm text-[#a8b6d1]">{data.objectifs.length}</span>
                <button type="button" onClick={() => setAjoutObjectif(true)} className="text-xs font-medium text-[#a8b6d1] hover:text-[#F4EFE6]" data-testid="plan-ajout-objectif">+ Ajouter</button>
              </div>
              <ul className="flex flex-col gap-3">
                {data.objectifs.map((o) => (
                  <li
                    key={o.id}
                    className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] p-3 transition-colors hover:border-[#dec2a3]/40"
                    data-testid={`plan-objectif-${o.id}`}
                    role="button" tabIndex={0} title="Mettre à jour l'objectif"
                    onClick={() => setObjectifOuvert(o)} onKeyDown={(e) => { if (e.key === "Enter") setObjectifOuvert(o); }}
                  >
                    <p className="text-sm text-[#eceff7]">{o.titre}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#dec2a3] transition-[width] duration-700"
                        style={{ width: `${o.pourcentage}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="chiffre text-xs text-[#a8b6d1]">
                        {o.atteint.toLocaleString("fr-FR")} / {o.cible.toLocaleString("fr-FR")} {o.unite}
                      </span>
                      {o.module ? (
                        <span className="etiquette rounded-md border border-[#dec2a3]/30 px-1.5 py-0.5 text-[#dec2a3]">
                          {o.module}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
                {data.objectifs.length === 0 ? (
                  <li className="text-sm text-[#9fb0cf]">Ajoute un objectif à la main, ou <Link to="/pilotage" className="underline underline-offset-4">renseigne tes chiffres</Link> : ton objectif du mois s'écrit tout seul.</li>
                ) : null}
              </ul>
            </Carte>

            {/* Actions */}
            <Carte haut className="order-1 p-4 sm:p-5 lg:order-none" testId="plan-colonne-actions">
              <div className="mb-3 flex items-center gap-3">
                <PastilleIcone>
                  <Flag className="size-4" />
                </PastilleIcone>
                <h2 className="etiquette-carte">Actions</h2>
                <span className="chiffre ml-auto text-sm text-[#a8b6d1]">
                  {actions.filter((a) => !a.fait).length}
                </span>
              </div>

              {/* Un seul geste pour ajouter : on tape, on valide */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (saisie.trim().length > 1) ajouter.mutate(saisie.trim());
                }}
                className="mb-3 flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.05] py-1.5 pl-3.5 pr-1.5"
              >
                <Plus className="size-4 shrink-0 text-[#a8b6d1]" />
                <input
                  value={saisie}
                  onChange={(e) => setSaisie(e.target.value)}
                  placeholder="Ajouter une action…"
                  data-testid="plan-champ-action"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#9fb0cf]"
                />
                <button
                  type="submit"
                  disabled={ajouter.isPending || saisie.trim().length < 2}
                  data-testid="plan-ajouter-action"
                  className="btn-principal !min-h-9 !px-4 !text-sm"
                >
                  Ajouter
                </button>
              </form>

              {priorite ? (
                <LigneAction
                  action={priorite}
                  prioritaire
                  enCours={false}
                  onBasculer={() => terminer.mutate(priorite.id)}
                  onSupprimer={() => retirer(priorite.id)}
                  onModifier={() => setAModifier(priorite)}
                />
              ) : null}

              <ul className="flex flex-col">
                {visibles.map((a) => (
                  <li key={a.id}>
                    <LigneAction
                      action={a}
                      enCours={false}
                      onBasculer={() => terminer.mutate(a.id)}
                      onSupprimer={() => retirer(a.id)}
                      onModifier={() => setAModifier(a)}
                    />
                  </li>
                ))}
              </ul>

              {visibles.length === 0 && !priorite ? (
                <p className="py-4 text-sm text-[#9fb0cf]" data-testid="plan-actions-vide">
                  {faites.length > 0
                    ? "Tout est fait pour aujourd'hui. Belle journée."
                    : "Ta première action t'attend : écris-la ci-dessus, ou prends un prospect dans Radar — la relance s'ajoute ici toute seule."}
                </p>
              ) : null}

              {faites.length > 0 ? (
                <details className="mt-3" data-testid="plan-faites">
                  <summary className="cursor-pointer text-sm text-[#a8b6d1] transition-colors hover:text-[#eceff7]">
                    {faites.length} terminée{faites.length > 1 ? "s" : ""}
                  </summary>
                  <ul className="mt-1">
                    {faites.map((a) => (
                      <li key={a.id}>
                        <LigneAction
                          action={a}
                          enCours={false}
                          onBasculer={() => terminer.mutate(a.id)}
                          onSupprimer={() => retirer(a.id)}
                          onModifier={() => setAModifier(a)}
                        />
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </Carte>

            {/* Processus */}
            <Carte className="order-3 p-4 sm:p-5 lg:order-none" testId="plan-colonne-processus">
              <div className="mb-3 flex items-center gap-3">
                <PastilleIcone>
                  <Repeat className="size-4" />
                </PastilleIcone>
                <h2 className="etiquette-carte">Processus</h2>
                <span className="chiffre ml-auto text-sm text-[#a8b6d1]">{data.processus.length}</span>
                <button type="button" onClick={() => setAjoutProcessus(true)} className="text-xs font-medium text-[#a8b6d1] hover:text-[#F4EFE6]" data-testid="plan-ajout-processus">+ Ajouter</button>
              </div>
              <ul className="flex flex-col gap-2">
                {data.processus.map((p) => (
                  <li key={p.id} data-testid={`plan-processus-${p.id}`}>
                    <button
                      type="button"
                      onClick={() => basculerProcessus.mutate(p.id)}
                      disabled={basculerProcessus.isPending}
                      data-testid={`plan-processus-basculer-${p.id}`}
                      className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-left transition-colors hover:border-[#dec2a3]/40 disabled:opacity-50"
                    >
                      <span
                        className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors ${
                          p.fait_aujourdhui
                            ? "border-[#DEC2A3] btn-champagne text-[#0f1b3a]"
                            : "border-white/25"
                        }`}
                      >
                        {p.fait_aujourdhui ? <CheckCircle2 className="size-3.5" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-[#eceff7]">{p.titre}</span>
                        <span className="etiquette text-[#9fb0cf]">{p.rythme}</span>
                      </span>
                      {p.serie > 0 ? (
                        <span className="chiffre shrink-0 text-sm text-[#dec2a3]">{p.serie} j</span>
                      ) : null}
                    </button>
                  </li>
                ))}
                {data.processus.length === 0 ? (
                  <li className="text-sm text-[#9fb0cf]">Ce que tu refais chaque semaine (relances, compta, post) : ajoute-le avec « + Ajouter ».</li>
                ) : null}
              </ul>
            </Carte>
          </div>
        ) : null}
      </div>

      <Confirmation ouvert={!!aRetirer} titre="Retirer cette action du plan ?" danger libelle="Retirer"
        texte={aRetirer ? `« ${aRetirer.titre} » sera retirée. Elle ne pourra pas être récupérée.` : undefined}
        onAnnuler={() => setARetirer(null)} onConfirmer={() => { if (aRetirer) supprimer.mutate(aRetirer.id); setARetirer(null); }}
        testId="plan-confirmer-retrait" />
      <ModifierAction action={aModifier} enCours={modifier.isPending} onFermer={() => setAModifier(null)}
        onValider={(v) => aModifier && modifier.mutate({ id: aModifier.id, ...v })} />
      <FormObjectif ouvert={ajoutObjectif} objectif={objectifOuvert} onFermer={() => { setAjoutObjectif(false); setObjectifOuvert(null); }} onFait={rafraichir} />
      <FormProcessus ouvert={ajoutProcessus} onFermer={() => setAjoutProcessus(false)} onFait={rafraichir} />
    </div>
  );
}

const CHAMP_FORM = "w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-sm text-[#eceff7] outline-none placeholder:text-[#7f90b0] focus:border-[#F4EFE6]/60";
const isoJour = (decalage: number) => {
  const d = new Date();
  d.setDate(d.getDate() + decalage);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** PLA-06 : modifier l'intitulé ou reporter une action. */
function ModifierAction({ action, enCours, onFermer, onValider }: {
  action: ActionPlan | null; enCours: boolean; onFermer: () => void;
  onValider: (v: { titre?: string; echeance_le?: string }) => void;
}) {
  const [titre, setTitre] = useState("");
  const [date, setDate] = useState("");
  const [idCourant, setIdCourant] = useState<string | null>(null);
  if (action && action.id !== idCourant) { setIdCourant(action.id); setTitre(action.titre); setDate(""); }
  return (
    <Dialog open={!!action} onOpenChange={(o) => { if (!o) onFermer(); }}>
      <DialogContent className="border-white/10 bg-[#101c3d] text-[#eceff7] sm:max-w-md" data-testid="plan-modifier-action">
        <DialogHeader>
          <DialogTitle className="titre-serif text-lg">Modifier l'action</DialogTitle>
          <DialogDescription className="text-[#a8b6d1]">Échéance actuelle : {action?.echeance || "—"}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={(e) => {
          e.preventDefault();
          onValider({ titre: titre.trim() && titre.trim() !== action?.titre ? titre.trim() : undefined, echeance_le: date || undefined });
        }}>
          <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Intitulé
            <input value={titre} onChange={(e) => setTitre(e.target.value)} className={CHAMP_FORM} data-testid="plan-modifier-titre" minLength={2} maxLength={200} />
          </label>
          <div className="flex flex-col gap-1 text-xs text-[#a8b6d1]">
            Reporter
            <div className="flex flex-wrap gap-2">
              {([["Demain", 1], ["Dans 3 jours", 3], ["Dans une semaine", 7]] as const).map(([l, j]) => (
                <button key={l} type="button" onClick={() => setDate(isoJour(j))} aria-pressed={date === isoJour(j)} className="puce-filtre">{l}</button>
              ))}
              <input type="date" value={date} min={isoJour(0)} onChange={(e) => setDate(e.target.value)} className={`${CHAMP_FORM} !w-auto`} data-testid="plan-modifier-date" aria-label="Nouvelle date" />
            </div>
          </div>
          <button type="submit" disabled={enCours || titre.trim().length < 2} className="btn-principal self-start" data-testid="plan-modifier-valider">
            <CalendarClock className="size-4" /> Enregistrer
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** PLA-09 / VIS-22 : créer un objectif à la main, ou mettre à jour son avancement. */
function FormObjectif({ ouvert, objectif, onFermer, onFait }: {
  ouvert: boolean; objectif: ObjectifPlan | null; onFermer: () => void; onFait: () => void;
}) {
  const [titre, setTitre] = useState("");
  const [cible, setCible] = useState("");
  const [unite, setUnite] = useState("clients");
  const [atteint, setAtteint] = useState("");
  const [cle, setCle] = useState<string | null>(null);
  const [confirmer, setConfirmer] = useState(false);
  const courant = objectif ? objectif.id : ouvert ? "nouveau" : null;
  if (courant !== cle) {
    setCle(courant);
    setTitre(objectif?.titre ?? ""); setCible(objectif ? String(objectif.cible) : ""); setUnite(objectif?.unite ?? "clients");
    setAtteint(objectif ? String(objectif.atteint) : "");
  }
  const num = (v: string) => Number(v.replace(",", "."));
  const envoyer = useMutation({
    mutationFn: () => objectif
      ? apiPatch<ObjectifPlan>(`/copilote/plan-action/objectifs/${objectif.id}`, { titre: titre.trim(), cible: num(cible), unite: unite.trim(), atteint: num(atteint || "0") })
      : apiPost<ObjectifPlan>("/copilote/plan-action/objectifs", { titre: titre.trim(), cible: num(cible), unite: unite.trim() }),
    onSuccess: () => { toast.success(objectif ? "Objectif mis à jour" : "Objectif ajouté"); onFait(); onFermer(); },
    onError: (e) => toast.error(errorMessage(e, "Objectif non enregistré")),
  });
  const effacer = useMutation({
    mutationFn: () => apiDelete<SupprimeOut>(`/copilote/plan-action/objectifs/${objectif?.id}`),
    onSuccess: () => { toast("Objectif retiré"); onFait(); onFermer(); },
    onError: () => toast.error("Retrait impossible"),
  });
  const valide = titre.trim().length >= 2 && num(cible) > 0 && unite.trim().length >= 1 && (!objectif || num(atteint || "0") >= 0);
  return (
    <>
      <Dialog open={!!courant && !confirmer} onOpenChange={(o) => { if (!o) onFermer(); }}>
        <DialogContent className="border-white/10 bg-[#101c3d] text-[#eceff7] sm:max-w-md" data-testid="plan-form-objectif">
          <DialogHeader>
            <DialogTitle className="titre-serif text-lg">{objectif ? "Mettre à jour l'objectif" : "Nouvel objectif"}</DialogTitle>
            <DialogDescription className="text-[#a8b6d1]">Un objectif chiffré : ce que tu vises, et où tu en es.</DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (valide) envoyer.mutate(); }}>
            <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Intitulé
              <input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ex. Signer 5 nouveaux clients" className={CHAMP_FORM} data-testid="plan-objectif-titre" />
            </label>
            <div className="grid grid-cols-3 gap-3">
              {objectif ? (
                <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Atteint
                  <input inputMode="decimal" value={atteint} onChange={(e) => setAtteint(e.target.value)} className={CHAMP_FORM} data-testid="plan-objectif-atteint" />
                </label>
              ) : null}
              <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Cible
                <input inputMode="decimal" value={cible} onChange={(e) => setCible(e.target.value)} placeholder="5" className={CHAMP_FORM} data-testid="plan-objectif-cible" />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#a8b6d1]">Unité
                <input value={unite} onChange={(e) => setUnite(e.target.value)} placeholder="clients, €…" className={CHAMP_FORM} data-testid="plan-objectif-unite" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={!valide || envoyer.isPending} className="btn-principal" data-testid="plan-objectif-valider">Enregistrer</button>
              {objectif ? (
                <button type="button" onClick={() => setConfirmer(true)} className="ml-auto inline-flex items-center gap-1.5 text-sm text-[#f3b0a8] hover:text-[#ffd0c9]" data-testid="plan-objectif-retirer">
                  <Trash2 className="size-3.5" /> Retirer
                </button>
              ) : null}
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Confirmation ouvert={confirmer} danger libelle="Retirer" titre="Retirer cet objectif ?" texte={objectif ? `« ${objectif.titre} » sera retiré du plan.` : undefined}
        onAnnuler={() => setConfirmer(false)} onConfirmer={() => { setConfirmer(false); effacer.mutate(); }} testId="plan-confirmer-objectif" />
    </>
  );
}

/** PLA-10 : ajouter un processus (ce que l'on refait régulièrement) sans passer par le chat. */
function FormProcessus({ ouvert, onFermer, onFait }: { ouvert: boolean; onFermer: () => void; onFait: () => void }) {
  const [titre, setTitre] = useState("");
  const [rythme, setRythme] = useState<"quotidien" | "hebdomadaire" | "mensuel">("hebdomadaire");
  const envoyer = useMutation({
    mutationFn: () => apiPost<ProcessusPlan>("/copilote/plan-action/processus", { titre: titre.trim(), rythme }),
    onSuccess: () => { toast.success("Processus ajouté"); setTitre(""); onFait(); onFermer(); },
    onError: (e) => toast.error(errorMessage(e, "Processus non enregistré")),
  });
  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) onFermer(); }}>
      <DialogContent className="border-white/10 bg-[#101c3d] text-[#eceff7] sm:max-w-md" data-testid="plan-form-processus">
        <DialogHeader>
          <DialogTitle className="titre-serif text-lg">Nouveau processus</DialogTitle>
          <DialogDescription className="text-[#a8b6d1]">Ce que tu refais régulièrement : relances, compta, publication…</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (titre.trim().length >= 2) envoyer.mutate(); }}>
          <input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ex. Relancer mes devis en attente" className={CHAMP_FORM} data-testid="plan-processus-titre" aria-label="Intitulé du processus" />
          <div className="flex flex-wrap gap-2">
            {(["quotidien", "hebdomadaire", "mensuel"] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRythme(r)} aria-pressed={rythme === r} className="puce-filtre capitalize">{r}</button>
            ))}
          </div>
          <button type="submit" disabled={envoyer.isPending || titre.trim().length < 2} className="btn-principal self-start" data-testid="plan-processus-valider">Ajouter</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Une ligne d'action : une case à cocher, et c'est tout. Le reste est dans le menu. */
function LigneAction({
  action,
  prioritaire = false,
  enCours,
  onBasculer,
  onSupprimer,
  onModifier,
}: {
  action: ActionPlan;
  prioritaire?: boolean;
  enCours: boolean;
  onBasculer: () => void;
  onSupprimer: () => void;
  onModifier: () => void;
}) {
  return (
    <div
      className={`flex items-center gap-3 border-b border-white/[0.07] py-3 last:border-0 ${
        prioritaire ? "rounded-xl border-b-0 bg-[#dec2a3]/[0.08] px-3" : ""
      }`}
      data-testid={`plan-action-${action.id}`}
    >
      <button
        type="button"
        onClick={onBasculer}
        disabled={enCours}
        aria-label={action.fait ? `Rouvrir ${action.titre}` : `Terminer ${action.titre}`}
        data-testid={`plan-case-${action.id}`}
        className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors duration-200 disabled:opacity-50 ${
          action.fait
            ? "border-[#DEC2A3] btn-champagne text-[#0f1b3a]"
            : "border-white/25 hover:border-[#dec2a3]"
        }`}
      >
        {action.fait ? <CheckCircle2 className="size-3.5" /> : null}
      </button>

      <div className="min-w-0 flex-1">
        {prioritaire ? <p className="surtitre !text-[0.62rem]">Priorité du jour</p> : null}
        <p className={`truncate text-sm ${action.fait ? "text-[#9fb0cf] line-through" : "text-[#eceff7]"}`}>
          {action.titre}
        </p>
        <div className="mt-1 flex items-center gap-2">
          {action.module ? (
            <span className="etiquette rounded-md border border-[#dec2a3]/30 px-1.5 py-0.5 text-[#dec2a3]">
              {action.module}
            </span>
          ) : null}
          {action.source ? <span className="etiquette hidden truncate text-[#9fb0cf] sm:inline">{action.source}</span> : null}
          {action.masquee ? <span className="etiquette text-[#9fb0cf]">rangée</span> : null}
        </div>
      </div>

      <span className="etiquette shrink-0 text-[#9fb0cf]">{action.echeance}</span>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Autres choix"
          data-testid={`plan-menu-${action.id}`}
          className="grid size-8 shrink-0 place-items-center rounded-full text-[#9fb0cf] transition-colors hover:bg-white/10 hover:text-[#eceff7]"
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 border-white/10 bg-[#16244a] text-[#eceff7]">
          {!action.fait ? (
            <DropdownMenuItem onClick={onModifier} data-testid={`plan-modifier-${action.id}`} className="gap-2 focus:bg-white/10 focus:text-[#eceff7]">
              <PencilLine className="size-3.5" /> Modifier ou reporter
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onClick={onSupprimer}
            data-testid={`plan-supprimer-${action.id}`}
            className="gap-2 focus:bg-white/10 focus:text-[#eceff7]"
          >
            <Trash2 className="size-3.5" /> Retirer du plan
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
