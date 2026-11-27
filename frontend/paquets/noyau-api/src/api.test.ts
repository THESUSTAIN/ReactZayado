import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, CLE_JETON, TOKEN_KEY, apiGet, apiPost, authHeaders, ecrireJeton, errorMessage, lireJeton, type Stockage } from "./index.ts";

function memoire(): Stockage & { d: Record<string, string> } {
  const d: Record<string, string> = {};
  return { d, getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; }, removeItem: (k) => { delete d[k]; } };
}

afterEach(() => vi.unstubAllGlobals());

describe("noyau-api", () => {
  it("même clé de jeton que le frontend standard", () => {
    expect(CLE_JETON).toBe("kairos_access_token");
    expect(TOKEN_KEY).toBe(CLE_JETON);
  });
  it("jeton lu, écrit, effacé", () => {
    const s = memoire();
    expect(authHeaders(s)).toEqual({});
    ecrireJeton("abc", s);
    expect(lireJeton(s)).toBe("abc");
    expect(authHeaders(s)).toEqual({ Authorization: "Bearer abc" });
    ecrireJeton(null, s);
    expect(lireJeton(s)).toBeNull();
  });
  it("appels relatifs à /api et erreurs FastAPI", async () => {
    const f = vi.fn(async (url: string) => (url.endsWith("/ko")
      ? new Response(JSON.stringify({ detail: "Accès réservé." }), { status: 403 })
      : new Response(JSON.stringify({ ok: true }), { status: 200 })));
    vi.stubGlobal("fetch", f);
    expect(await apiGet("/ok")).toEqual({ ok: true });
    expect(f.mock.calls[0][0]).toBe("/api/ok");
    const err = await apiPost("/ko", { a: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(403);
    expect(errorMessage(err)).toBe("Accès réservé.");
    expect(errorMessage(new Error("x"), "repli")).toBe("repli");
  });
});
