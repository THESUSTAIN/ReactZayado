# Paquets communs aux frontends Zayado

Code **sans interface** partagé par les applications `zayado-frontend`, `zayado-admin` et (bientôt)
`zayado-entreprise`. Aucun composant React, aucun style, aucun import d'une application : un frontend ne
dépend jamais d'un autre. Vérifié par `outils_dev/verifier_frontends.mjs` (CI).

| Paquet | Contenu |
|---|---|
| `noyau-api` | appels HTTP vers `/api` (relatif : chaque domaine relaie `/api` vers le même backend), jeton de session du domaine, erreurs |
| `noyau-session` | session entre domaines : réception du code de transfert, garde d'espace (rôle vérifié par le backend), envoi vers la connexion commune, déconnexion globale |

Utilisation : source TypeScript importée directement (`@zayado/noyau-api`, `@zayado/noyau-session`) par alias Vite et
`tsconfig` ; pas de publication ni de compilation séparée.
