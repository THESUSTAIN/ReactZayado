# 01 — Frontend

Trois interfaces, dont deux sont déployées.

| Interface | Technologie | Dossier | Déploiement |
|---|---|---|---|
| **Site public, boutique et Journal** (zayado.net) | Thème Shopify Liquid (Online Store 2.0) | `frontend/shopify/theme-v2/` (thème actif), `frontend/shopify/theme/` (sections d'origine) | Shopify, via `frontend/shopify/outils/*.py` |
| **app.zayado.net** (espaces connectés + VisionAct) | React 19 + Vite + TypeScript, servi par nginx | `frontend/zayado-frontend/` | Railway (`frontend/railway.json`) |
| Ancienne vitrine | React (CRA) | `frontend/vitrine-entreprise/` | Non déployée. Ses images sont lues par `frontend/shopify/outils/generer_produits.py` |

## Espaces de app.zayado.net (routes de `frontend/zayado-frontend/src/App.tsx`)

| Espace | Bloc | Routes | Code |
|---|---|---|---|
| **VisionAct** : Accueil, Plan d'action, Radar, Pilotage, Tunnels | 03 | `/`, `/plan-action`, `/radar`, `/pilotage`, `/tunnels` | `src/pages/copilote/`, `src/pages/zayado/`, `src/components/vision/` |
| **VisionAct** : Vision Board, Idées, Bien-être, Ma Foi, Agents, Processus, Revue | 03 | `/vision-board`, `/app/*` | `src/zy/pages/`, `src/zy/components/`, `src/zy/features/thesustain/` |
| **VisionAct** : Espace Entreprise | 03 | `/entreprise`, `/entreprise/rejoindre` | `src/zy/pages/Entreprise.jsx`, `src/pages/entreprise/` |
| **Espace client** : compte, achats, offres, paramètres, parrainage | 02 | `/compte`, `/acheter`, `/activer`, `/pricing`, `/parametres`, `/programmes` | `src/zy/pages/` |
| **Marketplace (espace vendeur)** | 02 | `/espace-vendeur` | `src/zy/components/vendeur/` |
| **Back-office administrateur** | 02 | `/admin` | `src/zy/pages/Admin.jsx`, `src/zy/components/admin/` |
| **Tunnels publics et paiement** | 02 | `/public/tunnel/*`, `/t/:slug` | `src/pages/tunnel/` |
| **Intégrations dans Shopify** (iframes) | 01 | `/embed/tarifs`, `/embed/exercice/:slug`, `/embed/confidentialite` | `src/zy/pages/*Embed.jsx` |
| Connexion, SSO pour d'autres apps | 05 | `/login`, `/connexion-externe` | `src/zy/pages/` |

Les pages publiques et légales de l'app redirigent vers zayado.net (`VersBoutique`, `VITE_SHOP_URL`).

## Pas encore dans le code

- **E-commerce Box & Packs** : se fera dans la boutique Shopify (produits, collections), sans nouveau front.
- **Espace expert** : aucune trace dans le code. À créer quand le besoin sera défini, comme un nouvel
  espace de `frontend/` adossé à un contexte du backend.

## Dette connue (ADR-001, lot 10)

- Deux clients API : `src/lib/api.ts` (typé) et `src/zy/lib/kairosApi.js`, plus une quinzaine d'appels `fetch` directs.
- Deux générations de code : `src/zy/` (JSX, portage CRA) et `src/pages/` (TS).
