# Zayado Administration — `admin.zayado.net`

Application frontend **indépendante** de la console d'administration (étape 2 de
`docs/architecture/SEPARATION-FRONTENDS.md`). Elle n'importe aucun fichier du tableau de bord standard ;
seuls partages : les paquets sans interface `frontend/paquets/noyau-api` et `noyau-session`, et le backend.

| Dossier | Contenu |
|---|---|
| `src/pages/` | `Administration.jsx` : la console (33 onglets, à l'identique de `app.zayado.net/admin`) |
| `src/ecrans/` | écrans de chaque onglet |
| `src/composants/` | composants d'affichage propres à l'admin |
| `src/layout/` | menu latéral (`MenuAdmin`), écrans d'attente, notifications |
| `src/session/` | garde d'accès (rôle admin vérifié par le backend), retour de transfert, déconnexion globale |
| `src/lib/` | appels API (client commun `@zayado/noyau-api`), droits, thème |
| `CARTE-MIGRATION.txt` | origine de chaque fichier repris de `frontend/zayado-frontend/src` |

Connexion : pas de page ici. Sans session, l'application envoie vers `<app>/auth/vers/admin` (connexion commune
si besoin), qui revient sur `/auth/retour#code=…` ; le code est échangé contre un jeton par le backend.

```bash
npm install --legacy-peer-deps
npm run dev          # http://localhost:3001 (relaie /api vers http://localhost:8001)
npm run typecheck && npm run build
node ../../outils_dev/verifier_frontends.mjs   # aucune dépendance vers une autre application
```

Image : `docker build -f frontend/zayado-admin/Dockerfile -t zayado-admin .` (racine du dépôt). Variables :
`BACKEND_URL` (backend privé), `URL_ESPACE_APP` (adresse de la connexion commune, `https://app.zayado.net`).
Côté backend : `URL_ESPACE_ADMIN` = adresse de cette application (sinon tout transfert est refusé).
