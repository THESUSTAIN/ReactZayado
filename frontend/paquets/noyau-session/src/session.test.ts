import { describe, expect, it, vi } from "vitest";
import { CLE_JETON, type Stockage } from "../../noyau-api/src/index.ts";
import {
  cheminSur, deconnexionGlobale, lireConfig, lireFragment, ouvrirEspace, recevoirTransfert, urlApp, urlConnexion, verifierEspace,
} from "./index.ts";

function memoire(initial: Record<string, string> = {}): Stockage & { d: Record<string, string> } {
  const d = { ...initial };
  return { d, getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; }, removeItem: (k) => { delete d[k]; } };
}
const rep = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });

describe("adresses", () => {
  it("chemins internes seulement", () => {
    expect(cheminSur("/admin?x=1")).toBe("/admin?x=1");
    for (const c of ["//evil.com", "https://evil.com", "/\\evil", "/a\nb", "", null, "javascript:x"]) expect(cheminSur(c)).toBe("/");
  });
  it("configuration et relais", () => {
    const cfg = lireConfig({ urlApp: "https://app.zayado.net/" });
    expect(cfg.urlApp).toBe("https://app.zayado.net");
    expect(urlConnexion(cfg, "admin", "/?onglet=logs")).toBe("https://app.zayado.net/auth/vers/admin?chemin=%2F%3Fonglet%3Dlogs");
    expect(urlApp(cfg, "//evil")).toBe("https://app.zayado.net/");
  });
  it("fragment", () => {
    expect(lireFragment("#code=abc&suite=%2Fx")).toEqual({ code: "abc", suite: "/x" });
    expect(lireFragment("#suite=/x")).toBeNull();
    expect(lireFragment("#code=abc&suite=https://evil")).toEqual({ code: "abc", suite: "/" });
  });
});

describe("transfert", () => {
  it("échange le code, range le jeton et efface l'adresse avant l'appel", async () => {
    const stockage = memoire();
    const ordre: string[] = [];
    const f = vi.fn(async (url: string, init: RequestInit) => {
      ordre.push("fetch");
      expect(url).toBe("/api/auth/transfert/echange");
      expect(JSON.parse(String(init.body))).toEqual({ code: "c".repeat(43) });
      return rep(200, { access_token: "JETON", role: "admin" });
    });
    const r = await recevoirTransfert(`#code=${"c".repeat(43)}&suite=%2F`, () => ordre.push("efface"), { fetch: f as unknown as typeof fetch, stockage });
    expect(r).toEqual({ statut: "ok", suite: "/", role: "admin" });
    expect(stockage.d[CLE_JETON]).toBe("JETON");
    expect(ordre).toEqual(["efface", "fetch"]);
  });
  it("code refusé (expiré, déjà utilisé, mauvais domaine) : aucun jeton", async () => {
    const stockage = memoire();
    const f = async () => rep(401, { detail: "Lien de connexion expiré ou déjà utilisé. Reconnecte-toi." });
    const r = await recevoirTransfert("#code=x", () => {}, { fetch: f as unknown as typeof fetch, stockage });
    expect(r).toEqual({ statut: "refuse", message: "Lien de connexion expiré ou déjà utilisé. Reconnecte-toi." });
    expect(stockage.d[CLE_JETON]).toBeUndefined();
  });
  it("sans code : rien n'est appelé", async () => {
    const f = vi.fn();
    expect(await recevoirTransfert("", () => {}, { fetch: f as unknown as typeof fetch })).toEqual({ statut: "aucun" });
    expect(f).not.toHaveBeenCalled();
  });
  it("ouverture d'un autre espace", async () => {
    const stockage = memoire({ [CLE_JETON]: "J" });
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer J");
      expect(JSON.parse(String(init.body))).toEqual({ espace: "admin", chemin: "/" });
      return rep(200, { url: "https://admin.zayado.net/auth/retour#code=x&suite=/" });
    });
    expect(await ouvrirEspace("admin", "//evil", { fetch: f as unknown as typeof fetch, stockage })).toContain("#code=");
    const refus = async () => rep(403, { detail: "Accès réservé." });
    await expect(ouvrirEspace("admin", "/", { fetch: refus as unknown as typeof fetch, stockage })).rejects.toThrow("Accès réservé.");
  });
});

describe("garde d'espace", () => {
  it("non connecté sans jeton, sans appel", async () => {
    const f = vi.fn();
    expect(await verifierEspace("admin", { fetch: f as unknown as typeof fetch, stockage: memoire() })).toBe("non_connecte");
    expect(f).not.toHaveBeenCalled();
  });
  it("décision du backend", async () => {
    const stockage = memoire({ [CLE_JETON]: "J" });
    const avec = (corps: unknown, status = 200) => ({ fetch: (async () => rep(status, corps)) as unknown as typeof fetch, stockage });
    expect(await verifierEspace("admin", avec({ autorises: ["app", "admin"] }))).toBe("autorise");
    expect(await verifierEspace("admin", avec({ autorises: ["app", "entreprise"] }))).toBe("refuse");
    expect(await verifierEspace("admin", avec({}, 500))).toBe("indisponible");
  });
  it("jeton révoqué (401) : effacé", async () => {
    const stockage = memoire({ [CLE_JETON]: "J" });
    const f = async () => rep(401, { detail: "Connexion requise." });
    expect(await verifierEspace("admin", { fetch: f as unknown as typeof fetch, stockage })).toBe("non_connecte");
    expect(stockage.d[CLE_JETON]).toBeUndefined();
  });
});

describe("déconnexion globale", () => {
  it("appelle le serveur puis efface le jeton, même hors ligne", async () => {
    const stockage = memoire({ [CLE_JETON]: "J" });
    const f = vi.fn(async () => rep(200, { ok: true }));
    await deconnexionGlobale({ fetch: f as unknown as typeof fetch, stockage });
    expect(f).toHaveBeenCalledWith("/api/auth/deconnexion-globale", expect.objectContaining({ method: "POST" }));
    expect(stockage.d[CLE_JETON]).toBeUndefined();
    const s2 = memoire({ [CLE_JETON]: "J" });
    await deconnexionGlobale({ fetch: (async () => { throw new Error("hors ligne"); }) as unknown as typeof fetch, stockage: s2 });
    expect(s2.d[CLE_JETON]).toBeUndefined();
  });
});
