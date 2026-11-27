import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { lireJeton } from "@zayado/noyau-api";
import "./styles/index.css";
import App from "./App";

// Thème choisi (clair / sombre) appliqué avant le premier affichage, comme sur le tableau de bord.
try { if (localStorage.getItem("kairos_theme") === "clair") document.body.classList.add("theme-clair"); } catch { /* stockage indisponible */ }

// Jeton de CE domaine joint à tous les appels fetch() vers /api (même comportement que la console d'origine).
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
      return origFetch(input, { ...init, headers });
    }
    return origFetch(input, init);
  };
})();

// Mêmes réglages que le tableau de bord (valeurs par défaut).
const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
