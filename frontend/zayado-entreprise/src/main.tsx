import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { lireJeton } from "@zayado/noyau-api";
import { queryClient } from "@/lib/base/queryClient";
import { enPro } from "@/lib/espace";
import "./styles/index.css";
import App from "./App";

// Thème choisi (clair / sombre) appliqué avant le premier affichage, comme dans Zayado Standard & Pro.
try { if (localStorage.getItem("kairos_theme") === "clair") document.body.classList.add("theme-clair"); } catch { /* stockage indisponible */ }

// Jeton de CE domaine joint à tous les appels fetch() vers /api ; en espace Pro, l'en-tête x-zayado-espace
// fait travailler le backend sur les données de l'organisation (modules autorisés par le titulaire seulement).
(() => {
  const origFetch = window.fetch.bind(window);
  const estApi = (url: string) => {
    try {
      const u = new URL(url, window.location.origin);
      return u.origin === window.location.origin && u.pathname.startsWith("/api");
    } catch { return false; }
  };
  window.fetch = (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : null;
    const jeton = lireJeton();
    if (url && jeton && estApi(url)) {
      const headers = new Headers(init.headers || {});
      if (!headers.has("Authorization")) headers.set("Authorization", `Bearer ${jeton}`);
      if (!headers.has("x-zayado-espace") && enPro()) headers.set("x-zayado-espace", "pro");
      return origFetch(input, { ...init, headers });
    }
    return origFetch(input, init);
  };
})();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
