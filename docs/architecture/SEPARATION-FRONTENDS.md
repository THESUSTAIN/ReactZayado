# Séparation des trois frontends — analyse et stratégie

Statut : organisation **confirmée le 2026-11-19** (§ 0). Avancement : § 8.

## 0. Organisation confirmée (directives du 2026-11-19)

| Application | Domaine | Périmètre |
|---|---|---|
| Zayado Standard & Pro | `app.zayado.net` | tableau de bord standard **et toutes les fonctionnalités Pro actuelles** (Plan d'action, Idées, Sources, Processus, Agents, Chatbot B2B) — rien n'est retiré ni désactivé |
| Zayado Administration | `admin.zayado.net` | administration complète, réservée aux administrateurs ; l'ancienne `app.zayado.net/admin` renvoie vers ce domaine après la bascule |
| Zayado Entreprise | `entreprise.zayado.net` | tout `/entreprise` + sa **propre implémentation** des fonctionnalités Pro (copies indépendantes, mêmes API) |

Règle fondamentale : les fonctionnalités Pro existent dans **deux** applications (Standard & Pro, Entreprise),
avec deux interfaces indépendantes sur les mêmes API. Aucun déplacement. Les liens doivent distinguer
« Pro de Standard » (`app.zayado.net/app/actions`…) et « Pro d'Entreprise » (`entreprise.zayado.net/…`).

Ordre : 1 socle d'authentification · 2 Administration · 3 Entreprise · 4 vérification des trois applications,
liens, redirections et permissions · 5 validation finale et préparation de la mise en production ·
6 identités visuelles. Aucune étape sans validation de la précédente.
Date : 2026-11-19.

## 1. État actuel

Un seul frontend, `frontend/zayado-frontend` (Vite + React 19, React Router, React Query, Tailwind/shadcn),
285 fichiers, ≈ 47 400 lignes, servi par nginx sur `app.zayado.net`, qui relaie `/api` vers le backend.

| Espace | Routes | Point d'entrée | Graphe d'imports |
|---|---|---|---|
| Standard | `/`, `/plan-action`, `/radar`, `/pilotage`, `/vision-board`, `/app/*`, `/compte`, `/parametres`… (`/espace-vendeur` redirige vers la Marketplace depuis 2026-12-07) | `App.tsx` | le reste |
| Administration | `/admin` (une page à onglets) | `zy/pages/Admin.jsx` (798 l.) | 37 fichiers, ≈ 7 800 lignes |
| Entreprise | `/entreprise`, `/entreprise/rejoindre` | `zy/pages/Entreprise.jsx` (2 047 l.) | 73 fichiers, ≈ 11 700 lignes |
| Connexion | `/login` | `zy/pages/Login.jsx` (519 l.) | 9 fichiers |

### Dépendances relevées

**Administration** — 16 fichiers propres (`zy/components/admin/*`, `pages/zayado/AdminTunnels`, `AdminPartenaires`) ;
emprunte au standard : `SideMenuPro` (menu), `themePro`, `kairosApi.js` (client API de 835 lignes, toutes
fonctions confondues), `VendeurDokan` (finances vendeurs), `droits.js`, `i18n`.

**Entreprise** — imbriquée dans la coque standard : `Header` (en-tête Kairos), `SideMenuPro`, `Sidebar` et
`BottomNav` (qui changent de contenu quand l'adresse commence par `/entreprise`), `Ok`, `TexteIA`, les vues
génériques `components/views/*` (tableaux, kanban…), `components/vision/*`, `sectionsEntreprise.js`, `espace.js`
(espace Perso / Pro), `AccesGate` (un salarié est confiné à `/entreprise`).

**Communs aux trois** : `lib/api.ts` et `kairosApi.js` (client HTTP), jeton `kairos_access_token` en
`localStorage`, `KairosProvider`, `I18nProvider`, `components/ui/*` (primitives shadcn), Tailwind et polices.

**Raccourcis vers Admin / Entreprise** (à repointer, sans changer apparence, icône, libellé ni place) :
`components/vision/menus.tsx` (palette de commandes, menu du compte, sélecteur d'espace),
`components/vision/chrome.tsx`, `zy/components/kairos/Sidebar.jsx`, `BottomNav.jsx`, `Header.jsx`,
`zy/pages/Parametres.jsx`, `AccesGate.jsx`, `zy/lib/acces.js`, `zy/lib/invitationEquipe.js`, `GuidedTour.jsx`.

**Backend** : contrôles d'accès côté serveur (`_admin`, `_exiger_admin`, rôles, membres d'entreprise) — inchangés.
Liens relatifs stockés dans les notifications (`/entreprise?vue=…`, `/admin`) et dans le pack Microsoft Teams
(`teams_ext.py`) : ils continueront de fonctionner par redirection depuis `app.zayado.net`.

### Contraintes d'authentification

- Jeton JWT (30 jours) dans le `localStorage` **propre à chaque domaine** : un jeton posé sur `app.zayado.net`
  n'est pas lisible depuis un autre domaine.
- Aucune révocation côté serveur : une déconnexion n'efface que le jeton du domaine courant.
- Connexion Google / Microsoft : adresse de retour `https://app.zayado.net/login` (enregistrée chez les fournisseurs).
- `Login.jsx` n'accepte en `?next=` que des chemins internes (`/…`).

## 2. Cible

```
frontend/
  zayado-frontend/        Tableau de bord standard + page de connexion commune   → app.zayado.net (inchangé)
  zayado-admin/           Application d'administration indépendante              → admin.<domaine>
  zayado-entreprise/      Application entreprise indépendante                    → entreprise.<domaine>
  paquets/
    noyau-api/            client HTTP, appels API typés, gestion du jeton (aucun composant visuel)
    noyau-session/        transfert de session entre domaines, garde de rôle, déconnexion globale
```

- Trois builds Vite, trois images Docker (nginx), trois services de déploiement, trois domaines.
- Chaque application a sa coque (mise en page, navigation, menus), son thème et ses composants.
- Les deux paquets `noyau-*` ne contiennent **aucune interface** : un frontend ne dépend jamais d'un autre.
- Les primitives génériques (shadcn : boutons, boîtes de dialogue…) sont recopiées dans chaque application
  puis stylées par elle ; c'est ce qui permet trois identités visuelles réellement indépendantes.
- Backend, API, base et logique métier : inchangés (deux routes d'authentification ajoutées, § 3).
- Chaque nginx relaie `/api` vers le même backend : aucun CORS à ouvrir.

## 3. Authentification commune entre domaines

La page `/login` reste sur `app.zayado.net`, à l'identique (design, structure, champs, OAuth).

1. Un visiteur non connecté sur `admin.…` ou `entreprise.…` est renvoyé vers
   `https://app.zayado.net/login?next=https://admin.…/chemin`.
2. Après connexion, la destination est choisie selon le rôle (règle centrale, § 4). Pour un autre domaine,
   le frontend demande au backend un **code de transfert** : `POST /api/auth/transfert` → code aléatoire,
   usage unique, valable 60 s, lié au compte et au domaine cible (liste autorisée en configuration).
3. Redirection vers `https://admin.…/auth/retour?code=…` ; l'application cible l'échange contre un jeton
   (`POST /api/auth/transfert/echange`) et le range dans son propre `localStorage`. Le jeton ne passe jamais dans une URL.
4. **Déconnexion globale** : ajout d'un compteur de session par compte (colonne ajoutée, migration additive),
   inclus dans le jeton ; « Se déconnecter » l'incrémente → les jetons des trois domaines deviennent invalides.
5. Contrôle de rôle à l'entrée de chaque application (un non-admin sur `admin.…` est renvoyé vers son espace),
   en plus des contrôles serveur existants, qui restent la vraie barrière.

Effet sur `Login.jsx` : **aucun changement visuel** ; seule la fonction de redirection après connexion accepte
en plus une adresse absolue appartenant à la liste des domaines autorisés et passe par le code de transfert.

## 4. Règle de redirection après connexion

| Profil | Destination |
|---|---|
| Administrateur | `admin.…` (avec accès conservé à `app.zayado.net` par le raccourci existant) |
| Salarié (accès limité à l'entreprise) | `entreprise.…` |
| Invitation d'équipe en attente | `entreprise.…/rejoindre?token=…` |
| Titulaire d'un espace entreprise sans espace perso | `entreprise.…` |
| Autres comptes | `app.zayado.net`, comme aujourd'hui (onboarding, vendeur, etc.) |
| `?next=` présent et autorisé | `next` |

## 5. Migration par étapes (sans régression)

| # | Étape | Visible pour les utilisateurs |
|---|---|---|
| 0 | Paquets `noyau-api` et `noyau-session` extraits ; le frontend standard les utilise | Non |
| 1 | Backend : routes de transfert + compteur de session (additif, testé) | Non |
| 2 | `zayado-admin` : écrans d'admin actuels déplacés tels quels dans la nouvelle application, nouvelle coque | Non (domaine pas encore publié) |
| 3 | `zayado-entreprise` : idem, avec sa propre coque (en-tête, menus, navigation mobile) | Non |
| 4 | Recette des deux applications sur domaines de test, comparaison écran par écran avec l'existant | Non |
| 5 | Bascule : raccourcis repointés (`VITE_URL_ADMIN`, `VITE_URL_ENTREPRISE`) ; `/admin` et `/entreprise*` sur `app.zayado.net` deviennent des redirections (liens d'e-mails, notifications, Teams) | Oui |
| 6 | Nettoyage : retrait de l'ancienne console admin du frontend standard, une fois la bascule validée. Les fonctionnalités Pro et entreprise y **restent** (§ 0) | Non |
| 7 | Nouvelles identités visuelles admin et entreprise (si décidé) | Oui |

Retour arrière jusqu'à l'étape 5 : remettre les deux variables d'adresse à vide → raccourcis et routes d'origine.

## 6. Points d'attention

- **Déploiement** : la production Railway déploie encore l'ancienne arborescence depuis Git. Les deux
  nouveaux frontends seront deux nouveaux services Railway avec chacun son domaine ; cela suppose d'abord que
  le dépôt restructuré soit déployable sur Railway (configuration des services à adapter, avec votre accord).
- **DNS** : deux enregistrements (CNAME vers Railway), certificats automatiques.
- **Notifications push et PWA** : les abonnements sont liés à `app.zayado.net`. Les notifications admin ou
  entreprise continueront d'y arriver, puis redirigeront ; un abonnement propre à chaque domaine est possible ensuite.
- **Microsoft Teams** : ajouter le domaine entreprise aux domaines autorisés du manifeste.
- **Espace « Pro »** (modules Actions / Agents ouverts en mode entreprise sur `/app/actions`, `/app/agents`) :
  ces pages appartiennent aujourd'hui au tableau de bord standard (voir question 2).
- **Volume** : ≈ 19 500 lignes à déplacer et à doter d'une nouvelle coque ; à livrer application par application.

## 7. Décisions (prises le 2026-11-19 — voir § 0)

1. Noms de domaine : sous-domaines `admin.zayado.net` et `entreprise.zayado.net` (recommandé), ou d'autres domaines.
2. Périmètre entreprise : `/entreprise` + `/entreprise/rejoindre` seulement, ou aussi les pages de l'espace Pro.
3. Design : déplacer d'abord les écrans à l'identique (nouvelle coque, mêmes écrans), puis refaire l'identité
   visuelle ensuite (recommandé) — ou refonte visuelle dès la séparation.

## 8. Avancement

| Étape | État | Tests |
|---|---|---|
| 1 — Session commune (backend) | **faite, à valider** | 26 tests dédiés + suite backend complète (323 réussis, 1 ignoré) + inventaire de référence |
| 0 — Paquets `noyau-api` / `noyau-session` | **faite, à valider** | 14 tests unitaires ; vérificateur d'indépendance |
| 2 — `zayado-admin` | **faite, à valider** | types + build ; 25 vérifications de parcours dans un vrai navigateur sur MariaDB ; comparaison des 33 onglets |
| 3 — `zayado-entreprise` (Ton entreprise + version Entreprise des fonctionnalités Pro) | **faite, à valider** | 26 + 9 vérifications navigateur sur MariaDB ; 10 vues identiques au pixel près ; retour arrière vérifié |
| 4 — Recette sur domaines de test | à faire | |
| 5 — Bascule des raccourcis (après votre validation) | à faire | |

### Étape 1 — détail

- Module `backend/zayado-backend/sessions_domaines_ext.py` ; 4 routes et 2 tables **ajoutées**, rien de modifié
  (`docs/AUDIT-REFONTE-2026-06.md` § N).
- Code de transfert : 256 bits aléatoires, seule l'empreinte SHA-256 est stockée, 60 s, usage unique par mise à jour
  atomique en base, lié au compte, à l'espace et au domaine (vérification de l'en-tête `Origin`), transmis dans le
  fragment `#` de l'adresse (jamais envoyé au serveur ni aux journaux). Le jeton n'apparaît que dans le corps de la réponse.
- Droits revérifiés en base au moment de l'échange : compte suspendu → 403, admin rétrogradé → 403.
- Déconnexion globale : version de session par compte, vérifiée par le middleware à chaque requête (cache de 15 s,
  mis à jour immédiatement sur l'instance qui reçoit la déconnexion). Jetons existants inchangés et valides.
- Sans `URL_ESPACE_ADMIN` / `URL_ESPACE_ENTREPRISE`, tout transfert répond 404 : aucun effet sur `app.zayado.net`.
- Testé sur la base de test SQLite de la suite ; la vérification sur MariaDB se fera au démarrage Docker local (étape 4).

### Étapes 0 + 2 — détail (2026-11-19)

**Créé**
- `frontend/paquets/noyau-api` (client HTTP, jeton du domaine) et `noyau-session` (transfert, garde d'espace,
  déconnexion globale) : TypeScript sans React ni composant, chacun avec ses tests.
- `frontend/zayado-admin/` : application complète (Vite, React, nginx, Dockerfile, configuration d'exécution
  `config.js`). Les 37 fichiers de l'ancienne console sont **copiés** (l'original reste en place) et réorganisés
  (`pages/`, `ecrans/`, `composants/`, `layout/`, `lib/`, `session/`) ; origine de chacun : `CARTE-MIGRATION.txt`.
- `outils_dev/verifier_frontends.mjs` : échoue si une application importe une autre application ou si un paquet
  commun importe une interface ou une bibliothèque (contrôle négatif vérifié).

**Adapté dans la copie admin uniquement**
- Menu propre (`MenuAdmin`, apparence identique) avec un bouton « Tableau de bord » en plus ; « Déconnexion »
  = déconnexion globale.
- Liens vers des pages du tableau de bord (`/entreprise…`, `/parametres`, `/t/…`, `/login`, `/app/actions`)
  → adresses complètes de `app.zayado.net`.
- Session absente ou révoquée (401) → connexion commune, retour automatique au même écran.

**Modifié ailleurs (ajouts seulement)**
- Tableau de bord standard : une route `/auth/vers/:espace` sans interface (relais vers l'autre domaine),
  utilisée par aucun raccourci. Page de connexion, raccourcis, navigation et ancienne `/admin` : inchangés.
- Docker local : service `zayado-admin` (port `PORT_ADMIN`, 8091 par défaut via le script) et
  `URL_ESPACE_APP` / `URL_ESPACE_ADMIN` pour le backend.
- `.railway/railway.ts` (non appliqué) : service `zayado-admin` **sans domaine**.
- CI : vérificateur, tests des paquets, types et build de l'admin, image Docker.
- `tests/conftest.py` : `ZAYADO_TEST_DATABASE_URL` permet de rejouer la suite sur MariaDB.
- Sauvegardes : le serveur de restauration garde son propre port (défaut 3306) — anomalie trouvée par la suite sur MariaDB.

**Tests**

| Contrôle | Résultat |
|---|---|
| Backend, base SQLite | 323 réussis, 1 ignoré |
| Backend, MariaDB 10.11, utilisateur sans droits d'administration | migrations 110/110 (2 passages) ; 316 réussis ; 4 écarts : inventaire (fichiers WhatsApp absents de l'environnement de test), sauvegardes (corrigé), 2 tests Telegram / suppression groupée sensibles à l'horodatage à la seconde de MariaDB, sans lien avec cette étape |
| Paquets communs (vitest) | 14 réussis |
| Tableau de bord standard | types, 10 tests, build : OK |
| Administration | types, build : OK ; nginx validé (`nginx -t`, en-têtes, relais `/api`, `Origin` transmis) |
| Indépendance des frontends | OK (et détection prouvée sur 3 violations volontaires) |
| Parcours navigateur réels (Chrome, backend sur MariaDB) | 25/25 : connexion commune puis arrivée sur l'admin, aucun code ni jeton dans l'adresse, code rejoué refusé, expiration réelle (62 s) refusée, autre domaine refusé, compte client refusé par le serveur, admin ouvert sans nouvelle saisie quand app est connecté, déconnexion globale (jetons app et admin refusés), ancien `/admin` fonctionnel |
| Comparaison des 33 onglets (ancien `/admin` / nouvelle admin) | mêmes onglets dans le même ordre ; zone de contenu identique au pixel près sur 31 onglets ; « Logs » et « Articles » diffèrent par leurs données du moment (journal en direct, notification) ; seule différence de mise en page : le bouton « Tableau de bord » du menu ; mêmes réponses serveur (503 attendus de Shopify / HeyGen non configurés en test) ; aucune exception JavaScript |

**Limites connues**
- Images Docker non construites ici (pas de moteur Docker) : à vérifier au démarrage local ; la CI les construit.
- La connexion d'un stockage Google/Microsoft depuis l'onglet « Branchements » revient sur `app.zayado.net`
  (adresse de retour enregistrée chez le fournisseur) : la connexion fonctionne, l'utilisateur atterrit sur app.
- Les notifications push de l'admin restent liées à `app.zayado.net` (inchangé).

### Retour arrière (étapes 0 + 2)

Aucune donnée n'est modifiée par ces étapes : les deux tables ajoutées ne servent qu'aux transferts.
1. **Avant toute mise en ligne** (situation actuelle) : rien à faire ; `app.zayado.net/admin` reste la console
   de référence. Ne pas démarrer `zayado-admin` suffit.
2. **Après une mise en ligne de test** : retirer `URL_ESPACE_ADMIN` du backend → tout transfert vers l'admin
   répond 404 ; arrêter ou supprimer le service `zayado-admin`. Les sessions existantes ne sont pas touchées.
3. **Retrait complet du code** : supprimer `frontend/zayado-admin`, `frontend/paquets` et la route
   `/auth/vers/:espace` ; aucune autre partie n'en dépend (garanti par le vérificateur).

### Étape 2 — complément après les directives du 2026-11-19

**Bascule des anciennes adresses d'administration, pilotée par le serveur** (`BASCULE_ESPACES=admin`)
- Inventaire des anciennes adresses : route `/admin` du tableau de bord ; raccourcis « Console admin » (menu du compte
  et palette de commandes), « Admin » (sélecteur d'espace, `chrome.tsx`) ; notifications « rendez-vous reprise » et
  « rendez-vous tunnel » (`/admin`). Aucun e-mail, intégration externe ni variable ne contient d'adresse d'administration
  (les `/admin` du thème Shopify désignent l'administration Shopify).
- `app.zayado.net/admin` : console d'origine tant que la bascule n'est pas active ; ensuite, renvoi par le relais de
  session vers `admin.zayado.net` (paramètres conservés), droit vérifié par le serveur. Tous les raccourcis et
  notifications menant à `/admin` suivent donc automatiquement, **sans changer leur apparence, leur libellé ni leur place**,
  et un retour arrière ne demande qu'une variable.
- Compte non administrateur : renvoyé vers Zayado Standard (relais et application d'administration).
- Fichiers : `frontend/zayado-frontend/src/pages/auth/AncienneAdmin.tsx` (nouveau), `App.tsx` (route `/admin` enveloppée),
  `pages/auth/VersEspace.tsx` (refus → tableau de bord) ; `frontend/zayado-admin/src/session/GardeAdmin.tsx` (refus →
  tableau de bord) ; backend `sessions_domaines_ext.py` (`bascule` dans `/api/auth/espaces`) ; `compose.dev.yml`,
  `.env*.example`, `.railway/railway.ts` (commentaires de bascule).

**Tests du complément**

| Contrôle | Résultat |
|---|---|
| Backend : session, bascule, architecture, inventaire, sécurité | 47 réussis (dont 27 de session) |
| Parcours sans bascule (Chrome, MariaDB) | 25/25 — ancienne `/admin` inchangée ; client refusé puis renvoyé vers Standard |
| Parcours avec `BASCULE_ESPACES=admin` | 6/6 — ancienne adresse sans session → connexion → admin (paramètres conservés) ; raccourci « Console admin » (libellé identique) → admin ; lien de notification `/admin` → admin ; client → reste sur Standard ; client sur `admin.` → renvoyé vers Standard |
| Retour arrière (variable retirée) | 1/1 — `app.zayado.net/admin` affiche de nouveau la console d'origine |

### Mise en production de l'administration (étape 5, après validation — rien n'est fait)

1. Railway : créer le service `zayado-admin` (Dockerfile `frontend/zayado-admin/Dockerfile`, `BACKEND_URL` privé,
   `URL_ESPACE_APP=https://app.zayado.net`) **sans domaine** ; sur `zayado-api` : `URL_ESPACE_ADMIN=<domaine Railway provisoire>`.
   Recette sur le domaine provisoire : aucun effet pour les utilisateurs.
2. DNS : `admin.zayado.net` (CNAME vers Railway) ; domaine attribué au service ; `URL_ESPACE_ADMIN=https://admin.zayado.net`.
3. Bascule : `BASCULE_ESPACES=admin` sur `zayado-api`.
4. Retour arrière à tout moment : retirer `admin` de `BASCULE_ESPACES` (effet immédiat, sans redéploiement du frontend).

### Étape 3 — Zayado Entreprise (2026-11-19)

Inventaire préalable : `INVENTAIRE-ENTREPRISE-PRO.md` (fonctionnalités, 151 routes API, permissions, dépendances).

**Créé** — `frontend/zayado-entreprise/` (129 fichiers, dont 101 fichiers sources copiés et réorganisés ; origine de chacun :
`CARTE-MIGRATION.txt` ; 5 composants de navigation du tableau de bord non repris : rail, barre du bas, sélecteur de langue,
mise en page du plan). Les originaux restent en place : Zayado Standard & Pro n'a perdu aucune fonctionnalité.

| Partie | Contenu |
|---|---|
| `pages/` | Ton entreprise (13 vues), invitation, `entreprise/` (bases, pages, indicateurs, démarrage) |
| `pages/pro/` | versions Entreprise : Plan d'action, Idées (page propre), Sources, Processus, Agents, Chatbot B2B |
| `layout/` | `MenuEntreprise` (même apparence que le menu d'origine) + groupe « Espace Pro » ; `CoqueEntreprise` pour les pages Pro ; écran « espace Pro non ouvert » |
| `session/` | garde (vérifiée par le backend), retour de transfert, déconnexion globale |
| `lib/espace.js` | espace Pro = organisation réelle du compte (`/api/espace/moi`), sans bascule perso/pro ni mémoire locale |

Adaptations dans la copie uniquement : pages Pro sans le rail ni la barre du tableau de bord ; chat plein écran sans rail ;
« Retour au Copilote » vers `app.zayado.net` ; toute adresse non servie ici (compte, réglages, vision, onboarding…)
s'ouvre sur `app.zayado.net` ; invitation : Microsoft / Google passent par la connexion commune (seule adresse de retour
déclarée chez les fournisseurs) ; nginx autorise l'affichage dans Microsoft Teams (onglets « Ton entreprise »).

**Distinction des liens Pro** : `app.zayado.net/app/actions`, `/app/agents`… = Pro de Standard (inchangé, jamais redirigé) ;
`entreprise.zayado.net/app/actions`… = Pro d'Entreprise (menu « Espace Pro »). Seules les adresses `/entreprise…`
basculent.

**Modifié ailleurs (ajouts)**
- Backend : `GET /api/auth/espaces/publics` (public, sans donnée de compte) pour les anciennes adresses ouvertes sans session ;
  pack Microsoft Teams : domaine Entreprise ajouté aux domaines autorisés quand il est configuré (version 1.4.0).
- Zayado Standard & Pro : `AncienEspace.tsx` (renvoi générique après bascule, admin et entreprise) ; routes `/entreprise` et
  `/entreprise/rejoindre` enveloppées ; `AncienneAdmin.tsx` s'appuie dessus. Aucun raccourci, libellé ni page modifié.
- Docker local (service `zayado-entreprise`, port `PORT_ENTREPRISE`, 8092 par défaut via le script), Railway (service sans
  domaine), CI (types, build, image), inventaire (658 routes).

**Tests**

| Contrôle | Résultat |
|---|---|
| Backend SQLite | 326 réussis, 1 ignoré |
| Backend MariaDB 10.11 (base neuve, utilisateur sans droits d'administration) | 317 réussis ; échecs variables d'une exécution à l'autre dans 4 modules non modifiés (abonnement automatique, Telegram, mindset, code TheSustain : comparaisons de dates à la seconde) + inventaire (fichiers WhatsApp absents de l'environnement) — aucun dans les sessions, Teams, l'entreprise ou les sauvegardes |
| Frontends | Standard, Admin, Entreprise : types, tests, build ; vérificateur d'indépendance OK (3 applications) |
| Parcours navigateur, sans bascule | 26/26 : connexion commune → vue demandée ; menu = menu d'origine + « Espace Pro » ; 10 vues sans erreur ; pages Standard ouvertes sur app ; racine du domaine ; membre Pro : idées de l'organisation, en-tête Pro envoyé, 6 fonctionnalités Pro ouvertes dans l'app Entreprise ; mêmes données que l'espace Pro de Standard, données personnelles intactes ; Pro de Standard toujours sur app ; déconnexion globale ; compte sans espace Pro → explication ; invitation : connexion commune → rejoindre → Ton entreprise |
| Parcours avec `BASCULE_ESPACES=admin,entreprise` | 9/9 Entreprise + 6/6 Admin : lien `/entreprise?vue=planning` sans session → entreprise (vue conservée) ; raccourci « Entreprise » (libellé identique) → entreprise ; Pro de Standard reste sur app ; salarié arrive automatiquement sur entreprise ; lien d'invitation app → page d'invitation entreprise |
| Retour arrière | `app.zayado.net/entreprise` et `/admin` affichent de nouveau les pages d'origine |
| Non-régression Admin | 25/25 |
| Comparaison visuelle (10 vues de Ton entreprise) | identiques au pixel près (contenu et menu visible) |

**Limites connues**
- Images Docker non construites ici (pas de moteur Docker) : la CI les construit ; à vérifier au démarrage local.
- Notifications push et installation de l'application (PWA) restent attachées à `app.zayado.net`.
- Microsoft Teams : à vérifier en recette réelle (connexion dans l'onglet après la bascule).
- Constats sur l'existant (plan d'action en espace Pro servi en données personnelles, etc.) : `INVENTAIRE-ENTREPRISE-PRO.md`.

### Retour arrière (étape 3)

Aucune donnée n'est modifiée. Retirer `entreprise` de `BASCULE_ESPACES` rétablit immédiatement les adresses d'origine ;
retirer `URL_ESPACE_ENTREPRISE` ferme les transferts vers l'application ; arrêter le service `zayado-entreprise`.
Retrait complet du code : `frontend/zayado-entreprise` et `AncienEspace` (le vérificateur garantit l'absence de dépendance).

### Étape 3 — ajustement du 2026-11-19 : « Ton entreprise » à la racine du domaine

À la demande : `entreprise.zayado.net` **est** l'interface entreprise, sans `/entreprise` dans l'adresse.
- `entreprise.zayado.net/?vue=…` = Ton entreprise ; `/rejoindre?token=…` = invitation.
- Anciennes adresses conservées par renvoi : `/entreprise?vue=…` → `/?vue=…`, `/entreprise/rejoindre` → `/rejoindre`
  (liens d'e-mails et de notifications, onglets Teams, liens internes repris de l'existant).
- Depuis `app.zayado.net` après bascule : `/entreprise?vue=planning` → `entreprise.zayado.net/?vue=planning`.
- Sélecteur d'espace de l'application Entreprise : « Entreprise » actif ; « Mon espace » et « Admin » ouvrent leurs applications.
- Fichiers : `App.tsx`, `AccesGate.jsx` (la racine n'exige pas d'offre perso, comme `/entreprise` à l'origine), `Header.jsx`,
  `menus.tsx`, `CoqueEntreprise.jsx`, `Entreprise.jsx`, `EntrepriseRejoindre.jsx`, `invitationEquipe.js`, `kairosApi.js`,
  `RetourTransfert.tsx` ; côté Standard : `AncienEspace.tsx` (correspondance des chemins).
- Tests : sans bascule 27/27, avec bascule 9/9 (Entreprise) et 6/6 (Admin), retour arrière 28/28 ; vérificateur d'indépendance OK.
