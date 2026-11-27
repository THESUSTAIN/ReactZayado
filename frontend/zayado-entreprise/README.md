# Zayado Entreprise — `entreprise.zayado.net`

Application frontend **indépendante** (étape 3 de `docs/architecture/SEPARATION-FRONTENDS.md`) :
« Ton entreprise » (tout `/entreprise`) **et** la version Entreprise des fonctionnalités Pro (Plan d'action, Idées,
Sources, Processus, Agents, Chatbot B2B). Les versions de Zayado Standard & Pro restent intactes sur `app.zayado.net` :
ce sont deux interfaces indépendantes sur les mêmes API.

| Dossier | Contenu |
|---|---|
| `src/pages/` | `Entreprise.jsx`, `EntrepriseRejoindre.jsx`, `entreprise/` (bases, pages, indicateurs, démarrage) |
| `src/pages/pro/` | versions Entreprise des pages Pro |
| `src/layout/` | menu de l'entreprise (`MenuEntreprise`, groupe « Espace Pro »), `CoqueEntreprise`, écrans d'attente |
| `src/composants/` | composants d'affichage propres à l'application (copies) |
| `src/session/` | garde d'accès (vérifiée par le backend), retour de transfert, déconnexion globale |
| `src/lib/` | appels API (client commun `@zayado/noyau-api`), droits, espace Pro |
| `CARTE-MIGRATION.txt` | origine de chaque fichier repris de `frontend/zayado-frontend/src` |

Adresses : « Ton entreprise » est la **racine du domaine** (`entreprise.zayado.net/?vue=planning`), l'invitation est
`/rejoindre?token=…` ; les anciennes adresses `/entreprise…` et `/entreprise/rejoindre` y renvoient (liens d'e-mails,
notifications, onglets Teams). Pages Pro : `/app/actions`, `/app/ideas`, `/app/sources`, `/app/processus`, `/app/agents`,
`/app/chatbot-b2b`. Toute autre adresse (compte, réglages, vision…) ouvre la page correspondante sur `app.zayado.net`. Espace Pro : actif quand le compte appartient à une organisation
dont le titulaire a ouvert des modules (`/api/espace/moi`), avec l'en-tête `x-zayado-espace: pro`.

```bash
npm install --legacy-peer-deps
npm run dev          # http://localhost:3002 (relaie /api vers http://localhost:8001)
npm run typecheck && npm run build
```

Image : `docker build -f frontend/zayado-entreprise/Dockerfile -t zayado-entreprise .` (racine du dépôt).
Variables : `BACKEND_URL`, `URL_ESPACE_APP`. Côté backend : `URL_ESPACE_ENTREPRISE` (+ `BASCULE_ESPACES=entreprise` à la bascule).
