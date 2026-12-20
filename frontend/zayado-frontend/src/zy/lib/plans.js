// Grille tarifaire Zayado — source unique pour la page Tarifs, l'onboarding,
// la landing et les paramètres. Les clés (essentielle, serenite, pro, business,
// entreprise) restent les mêmes qu'avant pour ne pas casser les abonnements
// existants ni le paiement Mollie ; seuls les noms affichés et les prix changent.
// Prix TTC (entreprise non assujettie à la TVA) partout, sauf mention contraire.
// Annuel = prix mensuel équivalent × 12 (arrondi rond, ≈ 2 mois offerts).
// Les prix ci-dessous sont les valeurs par défaut : ceux saisis dans Admin › Prix
// (GET /api/tarifs/grille) les remplacent au chargement — usePrix() rafraîchit l'écran.
import { useEffect, useState } from "react";

export const PLANS = [
  {
    // Plus d'offre gratuite : « essentielle » = compte sans offre active (accès bloqué).
    key: "essentielle", nom: "Aucune offre active", mensuel: 0, annuel: 0, masque: true,
    pourQui: "",
    points: [],
  },
  {
    // Rêveur : prix affiché et encaissé TTC (clientèle souvent non assujettie à la TVA).
    key: "reveur", nom: "Rêveur", mensuel: 15, annuel: 150, ttc: true,
    pourQui: "Pour poser ta vision, nourrir tes idées et goûter au cercle",
    points: ["Vision Boards illimités, lien public, Vision Book", "Images IA pour tes boards (3 / jour)", "Idées : capture, tri et développement par l'IA", "Chat IA qui connaît ton projet (usage équitable)", "Bien-être & Ma foi", "Un avant-goût du cercle : tes chiffres, le Radar découverte et 1 tunnel de vente"],
  },
  {
    key: "serenite", nom: "Solo", mensuel: 29, annuel: 288, star: true, ttc: true,
    fondateur: { mensuel: 24, annuel: 228 },
    pourQui: "Pour le solopreneur qui pilote seul",
    points: ["Tout Rêveur", "Cockpit du jour & Plan d'action (objectifs, actions, processus)", "Radar : 30 vrais prospects nommés / mois", "Radar local : recherches Google, pub Facebook prête, ventes immobilières", "3 tunnels de vente publiés + campagne prête à coller", "Pouls business (Qonto), revue hebdo, e-mail du lundi"],
  },
  {
    key: "pro", nom: "Pro", mensuel: 69, annuel: 708, ttc: true,
    fondateur: { mensuel: 49, annuel: 468 },
    pourQui: "Pour l'indépendant qui a des clients",
    points: ["Tout Solo", "Radar : 90 vrais prospects / mois", "Agent Business : ton chatbot client, à ta marque", "Documents IA : brief, plan 30 j, SWOT", "Séquence de lancement de tes tunnels", "Alertes WhatsApp & Telegram", "Support prioritaire"],
  },
  {
    // 99 € pour 3 personnes (Pro + 2 Solo) : 127 € si on les prenait séparément, soit −22 %.
    key: "business", nom: "Équipe", mensuel: 99, annuel: 990, ttc: true,
    pourQui: "Pour une petite équipe : jusqu'à 5 personnes, toi compris",
    economie: "127 € si pris séparément",
    points: ["Tout Pro pour toi", "Ton entreprise inclus, jusqu'à 5 personnes : pièces dans ton Drive, planning, absences et congés, chrono, décompte du mois",
      "2 comptes Solo inclus pour ton équipe (chacun son cockpit, sa Vision et son Radar)", "Radar : 150 vrais prospects / mois, partageable avec l'équipe",
      "3 chatbots clients, qui répondent avec tes documents", "Installation en 1 clic dans ton Google Drive ou ton OneDrive"],
  },
];

export const PLAN_ENTREPRISE = {
  key: "entreprise", nom: "Entreprise", devis: true, plancher: 299,
  pourQui: "Au-delà de 5 personnes, ou pour une installation Microsoft 365 complète",
  points: ["Tout Équipe, sans limite de personnes", "Installation SharePoint complète : listes Microsoft, droits par personne, Teams",
    "Ton domaine et ta propre clé IA", "Comptes et chatbots clients sans limite", "Accompagnement dédié à la mise en place"],
};

// Tarif fondateur (100 premiers clients, date de fin réglée côté serveur) :
// garanti tant que le client reste abonné. Montants encaissés : backend/commerce_ext.py.
export const PLANS_LANCEMENT = PLANS.filter((p) => ["reveur", "serenite", "pro"].includes(p.key));
// Offres affichées dans le comparatif (sans « essentielle »).
export const PLANS_GRILLE = PLANS.filter((p) => !p.masque);

// Essai « 1 mois pour 1 € » sur Solo, une fois par compte (Rêveur : 1 mois offert).
// ⚠ Garder aligné avec ESSAI_PRIX / ESSAI_JOURS côté serveur (commerce_ext.py).
// Essais (un seul par compte) : Solo 1 mois pour 1 € ; Rêveur 1 mois offert, sans carte bancaire.
export const ESSAI = { plan: "serenite", plans: ["serenite"], prix: 1, mois: 1 }; // défaut 20/12/2026, remplacé par Admin › Prix
export const REVEUR_OFFERT = { plan: "reveur", mois: 1 };
export const estEssai = (key) => ESSAI.plans.includes(key);
export const essaiDispoPour = (abo, key) => !!(abo?.essai?.disponible && (abo.essai.plans || [abo.essai.plan]).includes(key));
// « 1 mois » / « 2 mois » et « le premier mois » / « les 2 premiers mois » (plus de « les 1 premiers mois »).
export const essaiDuree = () => `${ESSAI.mois} mois`;
export const essaiPeriode = () => (ESSAI.mois === 1 ? "le premier mois" : `les ${ESSAI.mois} premiers mois`);
// « 1 mois pour 1 € » : texte de l'essai Solo, toujours égal à ce qui est appliqué au paiement (ESSAI_JOURS /
// ESSAI_PRIX sur Railway, lus via GET /api/tarifs/grille). Avant, « 2 mois » était écrit en dur à 15 endroits.
export const texteEssai = () => `${essaiDuree()} pour ${ESSAI.prix} €`;
// Prix mensuel en vigueur d'une offre (Admin › Prix), ex. prixMensuel("reveur") → 10.
export const prixMensuel = (key) => PLANS.find((p) => p.key === key)?.mensuel;
export const prixFondateurMois = (p, cycle) =>
  p.fondateur ? (cycle === "annuel" ? Math.round(p.fondateur.annuel / 12) : p.fondateur.mensuel) : null;
export const dateFinFr = (iso) => {
  try { return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); }
  catch { return iso; }
};

export const planNom = (key) => [...PLANS, PLAN_ENTREPRISE].find((p) => p.key === key)?.nom || key;
export const prixMois = (p, cycle) => (cycle === "annuel" ? Math.round(p.annuel / 12) : p.mensuel);
// Mention fiscale : entreprise non assujettie à la TVA → tout est affiché TTC.
export const TVA = 0.2;
export const taxe = (p) => (p.ttc ? "TTC" : "HT");
export const equivalent = (p, prix) => {
  const v = p.ttc ? prix / (1 + TVA) : prix * (1 + TVA);
  const txt = (Math.round(v * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 });
  return `soit ${txt} € ${p.ttc ? "HT" : "TTC"}`;
};

// Comparatif détaillé (✓ = inclus, texte = limite)
export const COMPARATIF = [
  ["Vision Boards illimités, lien public & Vision Book PDF", "✓", "✓", "✓", "✓"],
  ["Images IA pour le Vision Board", "3 / jour", "10 / jour", "10 / jour", "10 / jour"],
  ["Idées : capture, tri et développement par l'IA", "✓", "✓", "✓", "✓"],
  ["Chat IA qui connaît ton projet", "Sans limite*", "Sans limite*", "Sans limite*", "Sans limite*"],
  ["Cockpit du jour, priorités, check-in énergie", "—", "✓", "✓", "✓"],
  ["Pilotage : tes chiffres, ton point mort, ton objectif du mois", "✓", "✓", "✓", "✓"],
  ["Plan d'action : objectifs, actions, processus", "Objectifs & idées", "✓", "✓", "✓"],
  ["Bien-être & Mindset : carte du jour, parcours 7 jours, carnet", "✓", "✓", "✓", "✓"],
  ["Radar : signaux du jour", "5 / jour, 10 prospects suivis", "Illimités", "Illimités", "Illimités"],
  ["Radar : vrais prospects nommés (avec e-mail)", "—", "30 / mois", "90 / mois", "150 / mois"],
  ["Radar local : recherches Google, pub prête, ventes immobilières", "—", "✓", "✓", "✓"],
  ["Pouls business (Qonto), revue hebdo, e-mail du lundi", "—", "✓", "✓", "✓"],
  ["Tunnels de vente publiés (pages à ton nom, mentions légales, référencement)", "1", "3", "3", "3"],
  ["Séquence de lancement (contenus J-7 → J+3)", "—", "—", "✓", "✓"],
  ["Documents IA (brief, plan 30 j, SWOT)", "—", "—", "✓", "✓"],
  ["Agent Business : chatbot client à ta marque", "—", "—", "1", "3"],
  ["Chatbot qui répond avec tes documents", "—", "—", "—", "✓"],
  ["Alertes WhatsApp & Telegram", "—", "—", "✓", "✓"],
  ["Comptes inclus", "1", "1", "1", "3 (toi + 2 Solo)"],
  ["Ton entreprise (pièces, planning, absences, chrono, décompte)", "—", "—", "—", "Jusqu'à 5 personnes"],
  ["Support", "E-mail", "E-mail", "Prioritaire", "Prioritaire"],
];

// Ce que Zayado remplace (prix publics constatés en septembre 2026, indicatifs,
// hors taxes le plus souvent, facturation mensuelle). À mettre à jour si besoin.
export const OUTILS_REMPLACES = [
  { outil: "Apollo.io Basic", role: "Trouver de vrais prospects avec e-mail", prix: 59, devise: "$", inclus: "Solo" },
  { outil: "ChatGPT Plus", role: "Assistant IA", prix: 20, devise: "€", inclus: "Rêveur" },
  { outil: "Tidio Starter", role: "Chatbot client sur ton site", prix: 24, devise: "$", inclus: "Pro" },
  { outil: "Semrush Pro", role: "Mots-clés Google et volumes de recherche", prix: 139, devise: "$", inclus: "Solo" },
];

// ── Prix en vigueur (Admin › Prix) ──
// Une seule source : le serveur. On met à jour PLANS / PLAN_ENTREPRISE en place,
// puis on prévient les écrans abonnés (usePrix) pour qu'ils se redessinent.
const URL_API = `${process.env.REACT_APP_BACKEND_URL || ""}/api`; // même règle que kairosApi
let promessePrix = null;
const abonnesPrix = new Set();

export function appliquerGrille(grille) {
  if (!grille || typeof grille !== "object") return;
  for (const p of PLANS) {
    const g = grille.plans?.[p.key];
    if (!g) continue;
    if (typeof g.mensuel === "number") p.mensuel = g.mensuel;
    if (typeof g.annuel === "number") p.annuel = g.annuel;
    if (g.fondateur && typeof g.fondateur.mensuel === "number") p.fondateur = { mensuel: g.fondateur.mensuel, annuel: g.fondateur.annuel };
  }
  const plancher = grille.entreprise?.plancher;
  if (typeof plancher === "number") PLAN_ENTREPRISE.plancher = plancher;
  // Essai réellement appliqué par le serveur (audit du 10/12/2026, VEN-06) : les textes suivent la configuration.
  const e = grille.essai;
  if (e && typeof e.mois === "number" && e.mois > 0) {
    ESSAI.mois = e.mois;
    if (typeof e.prix === "number") ESSAI.prix = e.prix;
    if (Array.isArray(e.plans) && e.plans.length) { ESSAI.plans = e.plans; ESSAI.plan = e.plans.includes("serenite") ? "serenite" : e.plans[0]; }
  }
}

export function chargerPrix(force = false) {
  if (!promessePrix || force) {
    promessePrix = fetch(`${URL_API}/tarifs/grille`)
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => {
        if (g) {
          appliquerGrille(g);
          abonnesPrix.forEach((f) => f((v) => v + 1));
        }
      })
      .catch(() => {});
  }
  return promessePrix;
}

/** À appeler dans un écran qui affiche des prix : il se redessine quand les prix du serveur arrivent. */
export function usePrix() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    abonnesPrix.add(setVersion);
    chargerPrix();
    return () => { abonnesPrix.delete(setVersion); };
  }, []);
  return version;
}
