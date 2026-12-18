import type { Offre } from "@/zayado/types";
import { PLANS } from "@/zy/lib/plans";

/* Prix affiché d'une offre : lu dans la grille en vigueur (Admin › Prix, via usePrix), jamais écrit en dur.
   Avant : « 15 € / 29 € (24 €) / 69 € (49 €) » ici, alors que la page Tarifs affichait d'autres montants
   (audit du 10/12/2026, TUN-02). */
const CLE_PLAN: Record<Offre, string> = { Rêveur: "reveur", Solo: "serenite", Pro: "pro" };
export function prixOffre(offre: Offre): string {
  const p = (PLANS as Array<{ key: string; mensuel: number; fondateur?: { mensuel: number } }>).find((x) => x.key === CLE_PLAN[offre]);
  if (!p) return "";
  return p.fondateur ? `${p.mensuel} €/mois (fondateur ${p.fondateur.mensuel} €)` : `${p.mensuel} €/mois`;
}

/* Règles d'accès par offre — grille « Fonctionnalités par tarif » du dossier.
   Le cœur (Aujourd'hui, Plan d'action) n'est jamais bridé. */
export interface Droits {
  prix: string;
  signaux_par_jour: number | null; // null = illimité
  modes_radar: 1 | 2;
  prospects_max: number | null;
  enrichissement: boolean; // Dropcontact
  tunnels_max: number;
  sequences_lancement: boolean;
  campagne_pub: boolean;
  commission: string;
}

export const OFFRES: Offre[] = ["Rêveur", "Solo", "Pro"];

export const DROITS: Record<Offre, Droits> = {
  Rêveur: {
    get prix() { return prixOffre("Rêveur"); },
    signaux_par_jour: 5,
    modes_radar: 1,
    prospects_max: 10,
    enrichissement: false,
    tunnels_max: 1,
    sequences_lancement: false,
    campagne_pub: false,
    commission: "10 % (max 49 €)",
  },
  Solo: {
    get prix() { return prixOffre("Solo"); },
    signaux_par_jour: null,
    modes_radar: 2,
    prospects_max: null,
    enrichissement: false,
    tunnels_max: 3,
    sequences_lancement: false,
    campagne_pub: true,
    commission: "5 % (max 29 €)",
  },
  Pro: {
    get prix() { return prixOffre("Pro"); },
    signaux_par_jour: null,
    modes_radar: 2,
    prospects_max: null,
    enrichissement: true,
    tunnels_max: 3,
    sequences_lancement: true,
    campagne_pub: true,
    commission: "0 %",
  },
};

export const droitsDe = (offre: string | undefined): Droits => DROITS[(offre as Offre) in DROITS ? (offre as Offre) : "Rêveur"];
