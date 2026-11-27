/// <reference types="vitest/config" />
// Zayado Administration — application indépendante (admin.zayado.net).
// Seules dépendances partagées : les paquets SANS interface frontend/paquets/noyau-* (aucun import d'une autre application).
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Code repris de l'ancienne console (CRA) : lit process.env.REACT_APP_* → vide.
  define: { "process.env": "{}" },
  resolve: {
    alias: [
      { find: "@zayado/noyau-api", replacement: path.resolve(__dirname, "../paquets/noyau-api/src/index.ts") },
      { find: "@zayado/noyau-session", replacement: path.resolve(__dirname, "../paquets/noyau-session/src/index.ts") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      // lucide 1.x n'a plus les logos de marques : src/lib/lucide-react.tsx les rétablit (comme le tableau de bord).
      { find: /^lucide-react$/, replacement: path.resolve(__dirname, "./src/lib/lucide-react.tsx") },
      { find: "lucide-react-upstream", replacement: path.resolve(__dirname, "./node_modules/lucide-react") },
    ],
  },
  server: {
    host: true,
    port: 3001,
    proxy: { "/api": { target: "http://localhost:8001", changeOrigin: false } },
  },
  test: { include: ["src/**/*.test.{ts,tsx,js,jsx}"] },
});
