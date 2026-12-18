import { test, expect } from "vitest";
import { cheminOuvert, doitBloquer, lireMaintenance, roleDuJeton } from "./maintenance";

const jetonAvecRole = (role: string) => `x.${btoa(JSON.stringify({ sub: "u1", role })).replace(/=+$/, "")}.y`;

test("la connexion et les pages légales restent ouvertes, le reste est bloqué", () => {
  for (const c of ["/login", "/auth/retour", "/legal/cgv", "/connexion-externe"]) expect(cheminOuvert(c)).toBe(true);
  for (const c of ["/app", "/vision-board", "/parametres", "/loginx", "/legalement"]) expect(cheminOuvert(c)).toBe(false);
});

test("un administrateur n'est jamais bloqué ; un client l'est hors des pages ouvertes", () => {
  const actif = { active: true, message: "Retour à 14 h." };
  expect(doitBloquer(actif, "/app", roleDuJeton(jetonAvecRole("admin")))).toBe(false);
  expect(doitBloquer(actif, "/app", roleDuJeton(jetonAvecRole("client")))).toBe(true);
  expect(doitBloquer(actif, "/app", null)).toBe(true);
  expect(doitBloquer(actif, "/login", null)).toBe(false);
  expect(doitBloquer({ active: false, message: "" }, "/app", null)).toBe(false);
  expect(doitBloquer(null, "/app", null)).toBe(false);   // état illisible : on ne bloque jamais
});

test("jeton illisible : aucun rôle", () => {
  expect(roleDuJeton("pas-un-jeton")).toBe(null);
  expect(roleDuJeton(null)).toBe(null);
});

test("lecture de l'état : seule l'application « app » compte, une erreur ne bloque pas", async () => {
  const reponse = (corps: unknown, ok = true) => (async () => ({ ok, json: async () => corps })) as unknown as typeof fetch;
  expect(await lireMaintenance(reponse({ applications: { app: { active: true, message: "M" }, entreprise: { active: false } } })))
    .toEqual({ active: true, message: "M" });
  expect(await lireMaintenance(reponse({ applications: { app: { active: false }, marketplace: { active: true } } })))
    .toEqual({ active: false, message: "" });
  expect(await lireMaintenance(reponse({}, false))).toBe(null);
  expect(await lireMaintenance((async () => { throw new Error("réseau"); }) as unknown as typeof fetch)).toBe(null);
});
