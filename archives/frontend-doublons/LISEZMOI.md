# Doublons frontend archivés (audit d'architecture)

Fichiers retirés de `frontend/` car prouvés inutilisés. Conservés ici pour retour arrière.

| Ancien emplacement | Preuve |
|---|---|
| `frontend/src/features/thesustain/` | Copie octet par octet de `frontend/src/zy/features/thesustain/` (`diff -rq` vide). Aucun import (seul `@/zy/features/thesustain` est importé, par `zy/pages/MaFoi.jsx`). |
| `frontend/App.tsx` | Ancienne version de `frontend/src/App.tsx` (sans la redirection `VITE_SHOP_URL`). Hors `tsconfig.app.json` (`include: ["src"]`) ; `index.html` charge `/src/main.tsx`. |
| `frontend/index.css` | Ancienne version de `frontend/src/index.css`, importé seulement depuis `src/main.tsx`. |

Retour arrière : `git mv archives/frontend-doublons/<fichier> frontend/<emplacement>`.

## Ajout du 2026-11-18 (architecture cible, lot 1)

| Ancien emplacement | Preuve |
|---|---|
| `frontend/public/App.tsx` → `App.public.tsx` | Ancienne copie de `src/App.tsx` (291 lignes contre 287, contenu différent). Aucun import : `src/main.tsx` importe `./App.tsx`. Comme tout le contenu de `public/` est publié tel quel, ce code source était servi publiquement sur app.zayado.net/App.tsx. |
