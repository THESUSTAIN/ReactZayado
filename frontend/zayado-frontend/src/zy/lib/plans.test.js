import { test, expect } from "vitest";
import { PLANS, ESSAI, appliquerGrille, texteEssai, prixMensuel, essaiDuree } from "./plans";
import { prixOffre, DROITS } from "@/zayado/droits";

// Audit du 10/12/2026 (TAR-05, TUN-02, VEN-06) : les textes de prix et d'essai lisent la grille du serveur
// (Admin › Prix, ESSAI_* sur Railway) au lieu de montants écrits en dur. Aucun montant n'est décidé ici.

test("sans grille du serveur : essai par défaut 1 mois pour 1 € (décision du 20/12/2026)", () => {
  expect(texteEssai()).toBe("1 mois pour 1 €");
  expect(prixMensuel("reveur")).toBe(15);
});

test("la grille d'Admin › Prix remplace les prix affichés partout, y compris dans Radar › Tunnels", () => {
  appliquerGrille({
    plans: {
      reveur: { mensuel: 10, annuel: 100 },
      serenite: { mensuel: 24, annuel: 228, fondateur: { mensuel: 19, annuel: 180 } },
      pro: { mensuel: 49, annuel: 468, fondateur: { mensuel: 29, annuel: 276 } },
    },
    essai: { actif: true, prix: 1, jours: 30, mois: 1, plans: ["serenite"] },
  });
  expect(prixMensuel("reveur")).toBe(10);
  expect(prixOffre("Solo")).toBe("24 €/mois (fondateur 19 €)");
  expect(DROITS.Pro.prix).toBe("49 €/mois (fondateur 29 €)");
  expect(DROITS["Rêveur"].prix).toBe("10 €/mois");
  expect(essaiDuree()).toBe("1 mois");
  expect(texteEssai()).toBe("1 mois pour 1 €");
  expect(ESSAI.plans).toEqual(["serenite"]);
});

test("une grille sans information d'essai ne change pas l'essai", () => {
  const avant = { ...ESSAI };
  appliquerGrille({ plans: {} });
  expect(ESSAI).toEqual(avant);
  expect(PLANS.length).toBeGreaterThan(0);
});
