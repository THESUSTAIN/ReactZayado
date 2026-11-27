# Architecture cible — ReactZayado, plateforme SaaS dockerisée

- **Statut** : conception validée par la nouvelle orientation du 2026-11-18. Lots 0, 1 et 2 réalisés
  (sauf réécriture des 17 tests, lot 0b) — journal : `docs/AUDIT-REFONTE-2026-06.md` §L. Réalisation par lots
  (§8). **Aucun commit ni déploiement sans autorisation.**
- **Remplace** : la contrainte « dossiers déployés figés » d'`AUDIT-ARBORESCENCE-PHYSIQUE.md`. Ce
  document reste la cartographie fichier par fichier ; seules les cibles conditionnées au « lot A »
  deviennent réalisables maintenant.
- **Références** : `ADR-001-modular-monolith.md` (DDD, contrats, garde-fous), `ARCHITECTURE.md` (flux actuels).

## 1. Ce que l'audit impose (vérifié dans le code et la documentation Railway)

| Fait | Conséquence sur la cible |
|---|---|
| Railway **n'exécute pas** `docker-compose.yml` : chaque service Compose devient un service Railway distinct, sans équivalent de `depends_on` | Compose sert au **développement et à la CI**. En production : un service Railway par conteneur, et des applications qui retentent leur connexion au démarrage |
| Dépôt multi-services sur Railway : racine du service vide, donc contexte de build = tout le dépôt ; Dockerfile désigné par `RAILWAY_DOCKERFILE_PATH` ou par un fichier de config au **chemin absolu** | Tous les Dockerfiles sont écrits pour un contexte = **racine du dépôt**. Cela permet aux deux backends d'embarquer `services_partages/` et `services_externes/` |
| Réseau privé `<service>.railway.internal`, disponible à l'exécution seulement (pas pendant le build) | Appels entre services par le réseau privé ; aucun appel réseau pendant le build |
| Tâches planifiées Railway : au plus toutes les 5 minutes, en UTC. Les volumes provoquent une courte coupure au redéploiement | Sauvegardes = service cron. Volume uniquement pour WhatsApp (session) |
| 7 boucles de fond dans le processus web (`RUN_CRONS`), plus `RAPPELS_ABONNEMENT` et `VISION_WEEKLY_EMAIL` | **Worker** = même image que l'API avec ces drapeaux activés ; l'API les désactive. Aucun code à réécrire pour séparer les rôles |
| Caches et limite de tentatives de connexion en mémoire | Une seule instance d'API tant que Redis n'est pas branché (phase 9) |
| `app.zayado.net` **est** VisionAct aujourd'hui : PWA installées, abonnements push et jetons liés à ce domaine | VisionAct **garde** `app.zayado.net`. Les espaces Zayado (compte, vendeur, admin) reçoivent leur propre sous-domaine (décision §9) |
| Base MySQL de production, 107 tables, 653 routes | Pas de migration vers PostgreSQL. Toute évolution de schéma passe par une migration versionnée et testée |

## 2. Arborescence exacte

```
ReactZayado/
├── frontend/
│   ├── zayado-frontend/              Application Zayado (Vite + React + TS)
│   │   ├── src/  public/  index.html  package.json  vite.config.ts  tsconfig*.json
│   │   ├── nginx.conf  docker-entrypoint.d/
│   │   └── Dockerfile                contexte = racine du dépôt
│   ├── shopify/                      site public + e-commerce zayado.net (thème Liquid, produits, scripts) — exclu des images
│   └── vitrine-entreprise/           ancienne vitrine (sources, non déployée)
├── backend/
│   └── zayado-backend/               API Zayado (FastAPI, Modular Monolith)
│       ├── server.py                 racine de composition (se vide lot après lot)
│       ├── modules_registre.py       ordre d'installation, contextes, applications
│       ├── offres_facturation/  marketplace/  acquisition/  reprise_cession/  administration/
│       ├── assets/  tests/  requirements.txt  demarrer.py
│       └── Dockerfile                API et worker (même image, rôles par variables)
├── visionact/
│   ├── visionact-backend/            API VisionAct
│   │   ├── pilotage/ radar/ bien_etre/ ma_foi/ agents/ entreprise/ engagement/ copilote/
│   │   ├── api/                      routeurs /api/copilote + schémas
│   │   ├── stockage/                 table `documents` puis base VisionAct
│   │   ├── app.py                    application FastAPI autonome (phase 6)
│   │   ├── tests/  requirements.txt  Dockerfile
│   └── visionact-frontend/           application Vite VisionAct (phase 7)
│       ├── src/  public/  package.json  vite.config.ts  nginx.conf  Dockerfile
├── services_partages/                paquet Python commun aux deux backends
│   ├── socle/                        config, base, temps, contexte de requête   ← phase 1
│   ├── identite/                     JWT, middleware, rôles, SSO, espaces Perso/Pro, comptes
│   ├── autorisations/                contrat « ce compte a-t-il accès ? » (droits par offre)
│   ├── notifications/                boîte, push, canaux (WhatsApp, Telegram)
│   ├── stockage/                     stockage objet (fichiers, médias)
│   ├── evenements/                   bus d'événements interne
│   └── contrats/                     interfaces publiques (dataclasses, Protocols)
├── services_externes/                adaptateurs fournisseurs (un seul point d'appel chacun)
│   ├── ia/                           texte (Mammouth, repli Emergent), images, vidéo (HeyGen)
│   ├── paiement/                     Mollie (paiements, abonnements, Connect)
│   ├── email/                        Brevo (envoi, contacts, entrant)
│   ├── whatsapp/                     service Node whatsapp-web.js (ex-WhatsApp-service/) + client
│   ├── telegram/
│   ├── shopify/                      jeton, Admin API, outils/ (scripts de la boutique)
│   ├── prospection/                  Apollo, DataForSEO, DVF
│   ├── productivite/                 Trello, Make, Teams, Google/Microsoft OAuth, classeurs
│   └── livraison/                    vide tant qu'aucun transporteur n'est choisi (suivi via Shopify)
├── bases_de_donnees/
│   ├── migrations/zayado/  migrations/visionact/   Alembic (phase 8) ; réparations actuelles d'abord
│   ├── schemas/                      schéma SQL de référence généré
│   ├── outils/                       cartographie.py, dump_schema.py   ← phase 1
│   ├── seeds/                        comptes de démonstration           ← phase 1
│   └── sauvegardes/                  sauvegarde / restauration MySQL + test de restauration
├── infrastructure_securite/
│   ├── docker/                       compose.dev.yml, compose.prod.yml, .env.example
│   ├── railway/                      un fichier de config par service Railway
│   ├── ci/                           scripts appelés par .github/workflows/
│   ├── monitoring/                   sondes externes, healthchecks
│   └── securite/                     clés VAPID, procédure de rotation des secrets, détection de secrets
├── tests/                            e2e Playwright, intégration entre services, inventaire de référence
├── outils_dev/                       photo des routes, couplage, diagnostics
├── docs/                             documentation uniquement
├── archives/                         fichiers retirés car prouvés inutiles (retour arrière)
└── .github/workflows/                exigé à la racine par GitHub
```

**Importations Python** : la racine du dépôt est dans le chemin Python (Docker : `PYTHONPATH=/srv:/srv/backend/zayado-backend`,
tests : `conftest.py`, lancement depuis `backend/zayado-backend/` : amorce dans `server.py`). Les modules
du backend Zayado gardent leurs noms courts (`commerce_ext`…) tant qu'ils n'ont pas été rangés.
Les nouveaux emplacements s'importent par leur chemin complet (`services_partages.socle.db`).

## 3. Cartographie des fichiers

La table fichier par fichier (104 lignes, dépendances mesurées) est dans
`AUDIT-ARBORESCENCE-PHYSIQUE.md`. Mises à jour apportées par cette conception :

| Élément | Cible révisée |
|---|---|
| `WhatsApp-service/` | `services_externes/whatsapp/service/` |
| `shopify/outils/` | `services_externes/shopify/outils/` |
| `shopify/` (thème, produits, journal, aimants, aperçus) | `frontend/boutique_shopify/` |
| `outils_dev/` | **reste** (demandé), sauf `cartographie.py` → `bases_de_donnees/outils/` |
| `tests/` (Playwright) | **reste** ; s'y ajoutent `tests/integration/` et `tests/reference/` |
| `frontend/` écrans VisionAct | `visionact/frontend/` (phase 7) |
| `.emergent/`, `memory/`, `test_reports/`, `design_guidelines.json`, `plan/` | `archives/emergent/` (phase 10, une fois Emergent abandonné) ; `memory/*.md` → `docs/historique/` |

## 4. Conteneurs

```mermaid
flowchart LR
  subgraph Public
    U[Navigateur / PWA]
    S[Shopify zayado.net]
    W[Mollie · Shopify · Telegram · Brevo<br/>webhooks]
  end
  subgraph Railway["Projet Railway (production, staging)"]
    ZF[zayado-frontend<br/>nginx + SPA Zayado]
    VF[visionact-frontend<br/>nginx + SPA VisionAct]
    ZA[zayado-api<br/>FastAPI]
    VA[visionact-api<br/>FastAPI · phase 6]
    WK[zayado-worker<br/>même image, tâches de fond]
    WA[whatsapp<br/>Node + Chromium<br/>volume /data]
    BK[sauvegardes<br/>cron]
    DB[(MariaDB Zayado<br/>Hostinger, existante)]
    DBV[(Base VisionAct<br/>phase 8)]
    R[(Redis<br/>phase 9)]
  end
  U -->|app.zayado.net| VF
  U -->|espace.zayado.net| ZF
  S -->|iframes /embed| ZF
  W -->|/api/...webhooks| ZF
  ZF -->|/api privé| ZA
  VF -->|/api privé| VA
  VA -->|SSO, droits, notifications<br/>HTTP privé + jeton de service| ZA
  ZA --> DB
  WK --> DB
  VA --> DBV
  ZA <-->|HTTP + secret partagé| WA
  BK --> DB
  ZA -.-> R
  WK -.-> R
```

| Conteneur | Image | Exposition | Santé | Redémarrage | Données |
|---|---|---|---|---|---|
| `zayado-frontend` | `frontend/Dockerfile` (Node → nginx) | Public | `GET /` | toujours | aucune |
| `zayado-api` | `backend/zayado-backend/Dockerfile` | Privé (via nginx) | `GET /api/` | toujours | MySQL |
| `zayado-worker` | `backend/zayado-backend/Dockerfile`, `RUN_CRONS=1` | Aucune | `GET /api/` (port interne) | toujours | MySQL |
| `visionact-api` | `visionact/backend/Dockerfile` | Privé | `GET /api/` | toujours | base VisionAct |
| `visionact-frontend` | `visionact/frontend/Dockerfile` | Public | `GET /` | toujours | aucune |
| `whatsapp` | `services_externes/whatsapp/service/Dockerfile` | Privé | `GET /health` | toujours | volume `/data` |
| `sauvegardes` | `bases_de_donnees/sauvegardes/Dockerfile` | Aucune | code de sortie | cron | stockage objet |
| `mysql`, `redis` | officielles | dev : réseau `donnees` ; prod : services managés Railway | natives | toujours | volumes |

Tant que `visionact-api` n'existe pas (phases 1 à 5), VisionAct tourne **dans** `zayado-api`, comme
aujourd'hui, et `visionact-frontend` **est** `zayado-frontend`. Les conteneurs VisionAct n'apparaissent
qu'au moment où leur code est réellement séparé : aucun conteneur vide.

## 5. Communications entre services

| De → vers | Canal | Sécurité |
|---|---|---|
| Navigateur → frontends | HTTPS (domaines Railway, certificats automatiques) | CSP, HSTS (nginx) |
| Frontend → API | `/api` proxyfié par nginx vers `*.railway.internal` | même origine : pas de CORS, jeton Bearer |
| VisionAct → Zayado | API privée `/interne/v1/*` : identité (SSO existant), droits d'accès, notifications | jeton de service signé, réseau privé uniquement |
| API ↔ WhatsApp | HTTP privé dans les deux sens | secret partagé `WA_SERVICE_SECRET` (existant) |
| Fournisseurs → API | webhooks publics via nginx | signatures (Shopify HMAC, Mollie par relecture de l'API, secrets Telegram et Brevo) |
| API, worker → bases | réseau privé | identifiants par service, jamais dans les images |
| Modules d'un même backend | imports explicites + `services_partages.evenements` | garde-fous `tests/test_architecture.py` |

## 6. Orchestration retenue

- **Production : Railway, un service par conteneur**, depuis le même dépôt GitHub. Pour chaque service :
  racine vide, `RAILWAY_DOCKERFILE_PATH` (ou fichier de config au chemin absolu
  `infrastructure_securite/railway/<service>.toml`), *watch paths* propres, réseau privé, variables
  par service, environnements `staging` et `production`.
- **Migrations** : commande de pré-déploiement du service `zayado-api`
  (`python -m bases_de_donnees.migrer`), jamais au démarrage de plusieurs instances à la fois.
- **Développement et CI** : Docker Compose (`infrastructure_securite/docker/compose.dev.yml`), qui
  reproduit les mêmes conteneurs avec MySQL et Redis locaux.
- **Plan B** (hors Railway) : `compose.prod.yml` + Caddy (HTTPS automatique) sur un VPS. Il est
  maintenu pour ne pas dépendre d'une seule plateforme, mais il n'est pas la cible.

## 7. Bases de données

| Base | Aujourd'hui | Cible |
|---|---|---|
| **Zayado** | MariaDB Hostinger, 107 tables, dont 62 propriétés de VisionAct | MariaDB Hostinger : tables Zayado + services partagés (identité, droits, notifications) |
| **VisionAct** | Mêmes 107 tables + table `documents` | Phase 8 : **base MySQL séparée** sur la même instance d'abord (même moteur, aucun changement de type), alimentée par une copie vérifiée des 62 tables et de `documents`. Bascule réversible |
| **Redis** | absent | Phase 9 : cache, limite de tentatives, verrous des tâches de fond, file de travaux |

Sauvegardes : `mysqldump --single-transaction` quotidien vers un stockage objet (rétention 30 jours),
et **test de restauration automatique** chaque semaine dans une base jetable. Le test compte les tables
(107) et les lignes par table, et le compare au dump. La sauvegarde native des volumes Railway
s'ajoute en complément.

## 8. Plan de migration (lots)

Pour chaque lot : sauvegarde de l'état (archive dans `.sauvegardes/`, ignorée par Git), dépendances
listées, déplacement, imports et configs, tests, **comparaison avec l'inventaire de référence**
(routes, tables, colonnes, permissions, intégrations), documentation.

| Phase | Lot | Contenu | Prouvé par |
|---|---|---|---|
| 0 | Référence | Archive de l'état initial ; inventaire de référence lisible par une machine + comparateur ; liens de documentation | `tests/reference/`, test de non-régression |
| 0b | Tests réintégrés | Réécriture des 17 tests « serveur en ligne » en tests d'intégration autonomes (`tests/integration/`) | suite complète |
| 1 | Squelette physique | `services_partages/socle`, `bases_de_donnees/outils` et `seeds`, outils de sécurité, archivage des doublons, chemin Python | inventaire identique, suite complète |
| 2 | Docker | Dockerfiles (contexte racine), Compose dev/prod, Railway par service, `.env.example`, CI (build des images + tests) | `docker compose config`, CI |
| 3 | Zayado | Domaines regroupés dans `backend/` | inventaire, suite |
| 4 | Partagés | Identité et `User`, autorisations (contrat des droits), notifications, stockage, événements | contrats testés |
| 5 | Externes | IA (dont le choix du modèle par offre), Mollie, Brevo, Shopify, WhatsApp, Telegram | tests d'adaptateurs simulés |
| 6 | VisionAct API | `visionact/backend` en paquet, puis application FastAPI autonome + conteneur, appels à Zayado par `/interne/v1` | tests inter-applications |
| 7 | VisionAct front | Application Vite séparée et conteneur | build + e2e |
| 8 | Base VisionAct | Copie vérifiée, bascule, retour arrière | test de migration sur copie |
| 9 | Échelle | Redis, worker, plusieurs instances | test de charge à 2 instances |
| 10 | Exploitation | Monitoring externe, logs centralisés, sauvegardes automatiques, bascule de production, archivage Emergent | répétition de la bascule et du retour arrière |

**Retour arrière** : jusqu'à la bascule (phase 10), la production actuelle continue de tourner sur
l'ancienne configuration et le dernier commit déployé. À partir du lot 1, **le nouveau code ne se
déploie plus avec l'ancienne configuration Railway** (racine `backend`), car il a besoin de
`services_partages/`. Revenir en arrière consiste à redéployer le commit `6b658f0` avec l'ancienne
configuration.

## 9. Risques et tests nécessaires

| Risque | Parade | Test |
|---|---|---|
| Fonction perdue lors d'un déplacement | Inventaire de référence + comparateur à chaque lot | `tests/reference` (routes, tables, colonnes, permissions) |
| Fuite de données entre comptes ou entreprises | Filtre central par espace (ADR lot 8) | tests d'isolation : un compte A ne lit jamais une ressource de B, en Perso comme en Pro |
| Rupture entre VisionAct et Zayado | Contrats versionnés `/interne/v1` | tests de contrat des deux côtés |
| Secrets dans les images ou dans Git | `.dockerignore`, aucune variable sensible en `ENV` ou `ARG`, détection de secrets en CI | scan gitleaks, inspection de l'historique des images en CI |
| Tâches de fond exécutées en double | Worker unique (`RUN_CRONS`), puis verrous Redis | test à 2 instances |
| Migration de schéma destructrice | Migrations seulement additives, essayées d'abord sur une copie de production | test de migration + restauration |
| Changement de domaine de VisionAct (PWA, push) | VisionAct garde `app.zayado.net` | e2e PWA et push |
| Dérive de la configuration Railway | Config versionnée dans `infrastructure_securite/railway/` | revue de PR |
| **Fichiers stockés chez Emergent** (photos d'Élan, médias du carrousel : `integrations.emergentagent.com`) | Stockage S3 propre (`services_partages/stockage`) + copie des objets existants avant de quitter Emergent | test de lecture de chaque objet après copie |
| **`railway.json` plus lus après le 2026-12-01** (production actuelle comprise) | Nouvelle config `.railway/railway.ts` ; vérifier les réglages du tableau de bord des services actuels avant cette date | `railway config plan` |
| Pas de fichier de verrouillage (`yarn.lock`, `package-lock.json`) | Générer et versionner les deux | builds CI identiques d'un jour à l'autre |
| Builds Docker non testés localement | Builds et démarrage en CI (le bac à sable de conception n'a pas accès à Docker Hub) | job CI « images + santé » |

### Décisions à prendre (n'empêchent pas les lots 0 à 3)

1. **Domaines** : VisionAct sur `app.zayado.net` (recommandé) et Zayado connecté sur `espace.zayado.net` ?
2. **Stockage des sauvegardes** : quel stockage objet (S3, Cloudflare R2, Backblaze) ?
3. **Monitoring** : quelle sonde externe et quel suivi d'erreurs (par exemple Better Stack et Sentry) ?
