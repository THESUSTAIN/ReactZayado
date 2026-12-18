import { test, expect } from "vitest";
import { cheminOuvert, doitBloquer, lireMaintenance } from "./maintenance";

test("la connexion reste ouverte à tous, le reste est bloqué pour un compte sans accès", () => {
  for (const c of ["/login", "/auth/retour", "/legal/cgv", "/connexion-externe"]) expect(cheminOuvert(c)).toBe(true);
  for (const c of ["/app", "/vision-board", "/parametres", "/loginx", "/legalement"]) expect(cheminOuvert(c)).toBe(false);
});

test("seul le serveur décide (« acces ») : aucun rôle lu par l'interface", () => {
  const sansAcces = { active: true, message: "Retour à 14 h.", acces: false };
  const avecAcces = { active: true, message: "Retour à 14 h.", acces: true };
  expect(doitBloquer(sansAcces, "/app")).toBe(true);
  expect(doitBloquer(avecAcces, "/app")).toBe(false);
  expect(doitBloquer(sansAcces, "/login")).toBe(false);
  expect(doitBloquer({ active: false, message: "", acces: true }, "/app")).toBe(false);
  expect(doitBloquer(null, "/app")).toBe(false);   // état illisible : on ne bloque jamais (le serveur protège quand même)
});

test("la session en cours est envoyée au serveur, et seule « app » compte", async () => {
  let entetesRecus: unknown = null;
  const reponse = (corps: unknown, ok = true) => (async (_u: unknown, init?: RequestInit) => { entetesRecus = init?.headers; return { ok, json: async () => corps }; }) as unknown as typeof fetch;
  expect(await lireMaintenance({ Authorization: "Bearer j" }, reponse({ applications: { app: { active: true, message: "M", acces: false }, autre: { active: false } } })))
    .toEqual({ active: true, message: "M", acces: false });
  expect(entetesRecus).toEqual({ Authorization: "Bearer j" });
  expect(await lireMaintenance({}, reponse({}, false))).toBe(null);
  expect(await lireMaintenance({}, (async () => { throw new Error("réseau"); }) as unknown as typeof fetch)).toBe(null);
});
