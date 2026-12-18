# Audit et refonte progressive — compte rendu (juin 2026)

Guide appliqué : `docs/historique/Guide_audit_refonte_architecture_Zayado.md`. Rien n'a été déployé et aucune donnée de production n'a été touchée (base locale SQLite uniquement).

## A. Constats confirmés

| # | Problème | Preuve | Conséquence |
|---|---|---|---|
| 1 | `GET /api/marque` renvoie 401 sans connexion | Absent de `_ROUTES_PUBLIQUES_EXACTES` alors que `marque_ext.py` le déclare PUBLIC et que `Login.jsx` l'appelle avant connexion ; `curl` → 401 | Page de connexion et site affichaient la marque par défaut, pas celle de l'admin. 2 tests rouges. |
| 2 | Isolation des tests rompue | `conftest.py` faisait `os.environ.pop(EMERGENT_LLM_KEY…)` puis `server.py` → `load_dotenv()` rechargeait la clé de `backend/.env` | Appels IA réels pendant les tests (coût, non déterminisme) ; `test_relances` rouge. |
| 3 | 18 tests « serveur distant » mélangés à la suite autonome | Ils visent d'anciennes URL de préproduction (`kairos-vision…`, `faith-build-4…`) ou `localhost:8001` avec comptes démo ; 9 étaient des copies identiques de `tests/archive_serveur_distant/` | 86 échecs + 17 erreurs non liés au code. |
| 4 | `install_boutique_installation` appelé 2 fois | `server.py` (après `shopify_auth` puis après `prix`) ; 2 routes en double détectées sur `app.routes` | Routes dupliquées, ordre d'installation trompeur. |
| 5 | Doublon frontend `src/features/thesustain` | `diff -rq` vide avec `src/zy/features/thesustain` ; aucun import | Test `test_foi_cles.py` vérifiait la copie morte au lieu de la source active. |
| 6 | `frontend/App.tsx` et `frontend/index.css` périmés | Hors `tsconfig` (`include: ["src"]`), `index.html` charge `src/main.tsx`, contenu plus ancien | Confusion sur le fichier à modifier. |
| 7 | Test Vitest jamais exécutable | `memoireLogic.test.js` utilisait `test`/`expect` globaux (Jest/CRA), Vitest sans `globals` → « test is not defined » | Logique Mémoire non testée. |
| 8 | Fichiers locaux sensibles suivis par Git | `git ls-files` : `backend/kairos.db`, `memory/.tok_local` (JWT) | Données locales et jeton publiés sur GitHub. |
| 9 | `server.py` monolithique (7 400 lignes) | ~140 routes, modèles et logique dans un fichier | Maintenance difficile ; extraction progressive possible via le motif `install_xxx(globals())` existant. |

## B. Hypothèses à vérifier (non traitées)

- `vitrine-entreprise/` et `frontend/public/public/entreprise/` sont-ils encore servis en production ? Le README Shopify indique une redirection vers zayado.net. Vérification : logs nginx / Railway. Gardés en l'état.
- `exports/zayado-entreprise/Zayado-Entreprise-main/` : copie de référence design, sans usage par le code. Gardée.
- Les secrets présents dans l'historique Git (`kairos.db`, `.tok_local`, et clés collées dans le chat précédemment) : le retrait du suivi ne nettoie pas l'historique.

## C/D. Lots exécutés (chacun réversible par `git revert` du checkpoint)

| Lot | Modification | Fichiers |
|---|---|---|
| 1 | Isolation des tests : clés mises à `""` au lieu de `pop` | `backend/tests/conftest.py` |
| 2 | Tests serveur distant déplacés dans `archive_serveur_distant/` (copies identiques supprimées, versions plus récentes conservées) | `backend/tests/*` |
| 3 | `/api/marque` ajouté aux routes publiques | `backend/server.py` |
| 4 | Second `install_boutique_installation` retiré | `backend/server.py` |
| 5 | Doublons frontend archivés dans `archives/frontend-doublons/` (avec preuves) ; `test_foi_cles.py` pointé sur la source active | `frontend/`, `archives/`, `backend/tests/test_foi_cles.py` |
| 6 | Import explicite `vitest` dans le test Mémoire | `frontend/src/zy/features/thesustain/memoireLogic.test.js` |
| 7 | `kairos.db` et `memory/.tok_local` retirés du suivi Git (restent sur disque) + `.gitignore` ; test `test_hygiene_git.py` | `.gitignore`, `backend/tests/test_hygiene_git.py` |
| 8 | Extraction des domaines Processus et Demandes Collaborateurs hors de `server.py` (mêmes routes, tables, réponses) ; tests de caractérisation écrits et passés **sur l'ancien code** avant extraction | `backend/processus_ext.py`, `backend/demandes_collaborateur_ext.py`, `backend/server.py`, `backend/tests/test_processus_demandes.py` |

### Tests réellement exécutés

| Vérification | Avant | Après |
|---|---|---|
| `pytest backend/tests` (2 workers xdist) | 230 passés, 86 échecs, 17 erreurs, 1 ignoré | **237 passés, 0 échec**, 1 ignoré |
| `yarn typecheck` | OK | OK |
| `yarn build` | OK | OK |
| `vitest run` | 2 fichiers en échec (0 test exécuté) | 1 fichier, **8 tests passés** |
| Liste des routes (méthode + chemin, 653) | référence | **identique** (doublons en moins) |
| Tables SQLAlchemy | 107 | 107 |
| `curl` preview après redémarrage : `/api/`, `/api/marque` (sans jeton), `/api/processus`, `/api/demandes-collaborateur/mes`, `/api/auth/me` | — | 200 ; `/api/processus` sans jeton → 401 ; route admin avec compte Pro → 403 |
| Navigateur : `/login`, `/app/ma-foi`, `/app/collaborateurs` | — | pages chargées, 0 erreur JS |

Non vérifié : déploiement Railway, thème Shopify (non modifié), WhatsApp-service (non modifié), tests e2e Playwright (`tests/e2e`, nécessitent un serveur cible).

## E. Étapes suivantes proposées

1. **Rotation des secrets** (validation humaine) : `JWT_SECRET` (invalide `.tok_local` et tous les jetons existants), `SHOPIFY_CLIENT_SECRET`, Mollie, Brevo. Nettoyage d'historique Git (`git filter-repo`) seulement si nécessaire et décidé.
2. Poursuivre l'extraction de `server.py` par domaine, un lot à la fois, même méthode (candidats délimités : Agent Business, récupération du compte démo, comptes démo auto).
3. Décider du sort de `vitrine-entreprise/` et `exports/` après vérification des logs de production.
4. Avant de pousser sur GitHub/Railway : relancer `pytest`, `yarn build`, puis tester la page de connexion en production (marque).

## F. Deuxième passe (lots 9 à 12)

| Lot | Modification | Vérification ciblée |
|---|---|---|
| 9 | Agent Business → `backend/agent_business_ext.py` (republie `AgentBusiness`, `_agent_du_proprietaire`, `_consigne_agent`, `AGENTS_PAR_PLAN` dans `g` pour `agents_perso_ext` / `entreprise_assistant_ext` ; `_client_llm`, `_profil`, `_role_courant` lus à l'appel pour rester remplaçables) | `tests/test_agent_business.py` (4 tests) passé sur l'ancien code **puis** sur le nouveau |
| 10 | `/ia/statut` + `/admin/diagnostics` → `backend/diagnostics_ext.py` | Réponses JSON admin capturées avant/après : **identiques** |
| 11 | Récupération compte démo → `backend/compte_demo_ext.py` (tables lues à l'appel) | `tests/test_compte_demo.py` passé avant puis après |
| 12 | Frontend : une seule source pour la liste et les noms des offres (`OFFRES_PAYANTES`, `NOMS_OFFRES_PAYANTES` dans `zy/lib/droits.js`) ; 6 copies locales supprimées (Admin, AdminGestion, AdminEquipe, Parametres, PricingSuccess, Onboarding). Libellé admin « Aucune offre » conservé par surcharge. | `droits.test.js` (2 tests), typecheck, build, oxlint 0 erreur, navigateur : Admin › « Abonnés par offre » affiche Rêveur/Solo/Pro/Équipe/Entreprise, Réglages sans erreur JS |

Outils de contrôle ajoutés : `outils_dev/routes_snapshot.py` (liste routes + tables), `outils_dev/couplage.py <début> <fin>` (symboles d'une plage de `server.py` utilisés ailleurs).

Résultats après la passe : routes + tables **identiques** à la référence d'avant audit (commit 84fc4bd, 653 routes, 107 tables) ; pytest complet **243 passés, 0 échec** (lancé une fois, en fin de passe) ; vitest 10/10 ; build OK ; `curl` preview 200 sur les routes déplacées (Pro et admin). `server.py` : 7 412 → 6 923 lignes.

Non traité volontairement (risque non évaluable sans tests) : WhatsApp (`_get_connection` utilisé par 5 modules, `WA_SERVICE_SECRET` remplacé par les tests) et Telegram (`_tg_send` utilisé par 4 modules) — aucun test ne couvre ces flux. `zayado/AdminTunnels.tsx` garde sa table `essentielle → "Rêveur"` (choix d'affichage distinct, non fusionné).

## G. Filet de tests WhatsApp / Telegram (préalable à leur extraction)

`backend/tests/test_connexions_whatsapp_telegram.py` — 17 tests, aucun code de production modifié.
- Réseau simulé par un enregistreur (`Reseau`) qui vérifie URL, en-têtes (`x-service-secret`) et corps de chaque appel sortant ; IA simulée (`FauxLLM`) ou absente (repli `_repli`).
- WhatsApp : `/connections`, `start` (500 sans secret, 502 injoignable, pas de doublon), `restart`, `status` (synchronisation avec le direct, conservation si injoignable), webhooks `message` (IA + historique, repli), `ready` (relance avec actions en attente vers `/send`), `disconnected` (401/400/OK).
- Telegram : `connect` (422/400/502/500, webhook `BACKEND_PUBLIC_URL/api/webhooks/telegram/{uid}`, jeton chiffré Fernet), `status`, webhook (`/start`, « c'est fait », « dans l'app », « oui » → tâche ou décision, message libre IA/repli, fil réinjecté), `_md_vers_html`.
- Exécutés : seuls 17/17 ; avec `test_relances.py` 48/48 ; deux fois en parallèle (xdist) 17/17.

Points d'attention pour l'extraction : `_get_connection`, `_connection_json`, `_tg_send`, `_tg_traiter` sont lus via `g[...]` par 9 modules (canaux, connexions_vault, crm, part2, pilotage, rappels, relances, trello, agents_perso), tous installés **après** ce bloc ; certains les capturent à l'installation → republier ces noms dans `g` avant leur installation. `WA_SERVICE_SECRET`, `WA_SERVICE_URL`, `BACKEND_PUBLIC_URL`, `_fernet`, `_client_llm` doivent être lus dans `g` à l'appel (les tests les remplacent sur `server`).

## H. Revue de code — corrections appliquées et constats

| Point | Constat vérifié | Action |
|---|---|---|
| Import circulaire `routers/copilote.py` ↔ `routers/admin_tunnels.py` | Réel (imports différés dans des fonctions : pas de plantage, mais couplage croisé) | `modele_pour` déplacé dans `lib/tunnels_modeles.py` (dépend seulement de `lib.db`) ; `copilote` l'importe de là ; `admin_tunnels` le ré-exporte. Il ne reste qu'un sens : `admin_tunnels → copilote`. |
| `exec()` dans `tests/test_actualite.py` | Réel : le test exécutait des morceaux du source de `server.py` | Il appelle maintenant `server.termes_pertinence` / `server.article_pertinent` directement. |
| Import `*` dans `backend/conftest.py` | Réel, mais nécessaire au fonctionnement (alias du module `conftest`) | Remplacé par la liste explicite (fixtures + `MDP`, `FAUX`, `FauxHttp`, `PNG`…). Un premier essai sans `FAUX` a cassé `test_crm_liaisons` : corrigé avant de continuer. |
| Variable de boucle capturée (B023) | 3 cas (`boutique_installation_ext`, `entreprise_sheet_ext`, `entreprise_source_ext`) — fonctions appelées dans la même itération, donc sans bug réel | Valeurs liées en argument par défaut (comportement identique, alerte levée). |
| Import dynamique `shopify_ext.py` | `__import__("uuid")` en dur, sans entrée utilisateur | Remplacé par `import uuid`. |
| « 37 secrets en dur » dans les tests | Faux positif : valeurs factices (`test_cle`, `apollo-test`, mot de passe de comptes de test éphémères) passées à un réseau simulé | Aucun changement : un `.env.test` n'apporterait rien et rendrait la suite non autonome. |
| « 71 variables non définies » | `ruff --select F821` sur tout le backend : **0** | Rien à corriger ; l'outil de revue ne comprend pas le motif `install_xxx(globals())`. |
| Complexité `install_admin_plus` (413 l.) / `install_actualite` (396 l.) | Ce sont des conteneurs de 15 et 26 routes internes ; la complexité affichée est la somme | Non refactorisés maintenant (risque élevé, peu de tests sur ces écrans). Piste : sortir d'abord les fonctions pures (`_journal_admin`, calculs d'`admin_a_traiter`) au niveau du module, avec tests. |

Vérifications : ruff F/B023 propre sur les fichiers touchés (hors imports inutilisés déjà présents) ; tests ciblés 82/82 ; suite complète relancée une fois car `conftest.py` concerne tous les tests : **260 passés, 0 échec**.

## I. ADR-001 — Lot 1 : registre des modules par contexte + garde-fou d'architecture (2026-11-17)

Décision et feuille de route : `docs/architecture/ADR-001-modular-monolith.md`.

| Changement | Fichiers | Preuve |
|---|---|---|
| Les 58 paires `from x import install_x` + `install_x(globals())` de `server.py` sont remplacées par un registre ordonné. Chaque module y est rattaché à l'un des 13 contextes métier. Même ordre, mêmes appels, commentaires conservés. | `backend/modules_registre.py` (nouveau), `backend/server.py` (−176 lignes) | `outils_dev/routes_snapshot.py` avant/après : **653 routes et 107 tables identiques** (diff vide) |
| Le registre note ce que chaque module publie (`SYMBOLES_PUBLIES`) ou remplace (`SURCHARGES`) dans l'espace partagé. Lecture seule. | `modules_registre.py` | 146 symboles publiés, 3 surcharges : `_client_llm`, `_acces_actif`, `_activer_parrainage` |
| Garde-fou en cliquet : nouvelle dépendance entre contextes, nouveau cycle, nouvelle surcharge, ou installation directe dans `server.py` = échec. La dette connue est listée et ne peut que diminuer. | `backend/tests/test_architecture.py` (nouveau, 6 tests) | Test de mutation : retirer une dépendance de la liste fait bien échouer le test |

Suite complète, lancée en 3 groupes sur Python 3.10 local : **avant 243 passés / 17 échecs / 1 ignoré**,
**après 249 passés / 17 échecs / 1 ignoré**. Les 17 échecs sont les mêmes. Ils viennent tous de tests qui
appellent un serveur en ligne : `test_leads_aimants` (9), `test_tscheck_pilotage_imports` (4),
`test_tscheck_radar_entreprise_validation` (2), `test_tscheck_copilote_bienvenue` (2). Ils sont à ranger
dans `archive_serveur_distant/` (lot 2).
Non vérifiés : déploiement Railway, frontend (non modifié).

## J. ADR-001 — Lots 2 et 4 : tests autonomes et socle technique (2026-11-17)

| Changement | Fichiers | Preuve |
|---|---|---|
| 4 fichiers de tests qui appelaient un serveur en ligne (17 tests) rejoignent `archive_serveur_distant/` | `tests/archive_serveur_distant/` + LISEZMOI | Suite autonome sans échec |
| Socle technique extrait de `server.py`. `server.py` ré-exporte les **mêmes objets**, vérifié par un test d'identité | `backend/socle/{config,db,temps,contexte}.py`, `server.py` | 653 routes et 107 tables identiques |
| 57 modules importent le socle au lieu de le lire dans `g`. Réécriture guidée par l'AST : aucune variable locale masquée, aucune lecture restante. Ruff avant/après : aucune nouvelle alerte | 57 `*_ext.py` et assimilés | Lectures de `g` : 741 → 483 |
| Garde-fous ajoutés : lectures de `g` (cliquet par module), symboles du socle interdits dans `g`, socle sans dépendance métier, identité des ré-exports | `tests/test_architecture.py` (10 tests) | Échoue dès qu'une lecture de `g` est ajoutée |

Exception : `emails_ia_ext`, que son test installe avec un espace isolé (lot 4b).
Vérification : suite complète en 3 groupes, **253 passés, 0 échec, 1 ignoré**. Non vérifiés : Railway, frontend (non modifié).

## K. Arborescence globale en 7 blocs et séparation de VisionAct dans le code (2026-11-17)

| Changement | Fichiers | Preuve |
|---|---|---|
| Chaque contexte rattaché à une application (`zayado`, `visionact`, `services_partages`, `services_externes`). Nouveau contexte `radar` (apollo, radar_signaux), sorti de `reprise_cession`. Propriétaire de chaque table du noyau | `backend/modules_registre.py` | 3 nouveaux garde-fous : contexte → application, frontières entre applications (cliquet), propriétaire de chaque table |
| `lib/db.py` (stockage des routeurs `/api/copilote`) utilise `socle.db` au lieu de `sys.modules["server"]` | `backend/lib/db.py` | Mêmes objets ; suite complète verte |
| Inventaire des bases généré depuis le code | `outils_dev/cartographie.py` → `docs/bases-de-donnees/INVENTAIRE-TABLES.md` | 107 tables : Zayado 36, VisionAct 62, services partagés 8, services externes 1, + 28 collections `documents` |
| Documents rangés par bloc. README racine (copie du guide Shopify) remplacé par la carte du projet ; point 10 le plus récent reporté dans `shopify/README.md` | `docs/<bloc>/`, `docs/historique/`, `README.md`, `shopify/README.md` ; références mises à jour dans `ARCHITECTURE.md`, ce journal et `memory/SPEC.md` | Aucun lien cassé (chemins vérifiés) |

Aucun dossier déployé déplacé : `backend/`, `frontend/`, `WhatsApp-service/` et `shopify/` restent à la racine.

## L. Architecture cible dockerisée — lots 0, 1 et 2 (2026-11-18)

Conception : `docs/architecture/ARCHITECTURE-CIBLE.md`. Rien n'est commité ni déployé.

| Lot | Changement | Preuve |
|---|---|---|
| 0 | Archive de l'état initial (`.sauvegardes/`, ignoré par Git). **Inventaire de référence** lisible par une machine (`tests/reference/` : 653 routes avec accès et rôles, 107 tables + `documents` avec colonnes et index, 58 modules, variables d'intégration) + comparateur + test `test_inventaire_reference`. Liens de documentation réparés | Le comparateur détecte une route supprimée, une permission modifiée, une colonne retirée (test de mutation) |
| 1 | `backend/socle/` → `services_partages/socle/` (56 fichiers d'import mis à jour, racine du dépôt dans le chemin Python). Outils → `bases_de_donnees/outils/`, comptes de démo → `bases_de_donnees/seeds/`, clés VAPID → `infrastructure_securite/securite/`. Chemins `/app/...` codés en dur supprimés. Doublons archivés : `frontend/public/App.tsx` (code source publié), `backend/lib/kairosApi.js` | Inventaire identique ; le comparateur a détecté puis fait corriger une variable `DATABASE_URL` sortie du périmètre analysé |
| 2 | Dockerfiles depuis la racine du dépôt (API/worker, frontend, WhatsApp, sauvegardes), `demarrer.py`, `bases_de_donnees/migrer.py` (pré-déploiement), Compose dev et prod (réseaux `public`/`interne`/`donnees` isolé, volumes, healthchecks, redémarrage), Caddy (HTTPS hors Railway), `.env.example` (155 variables), `.railway/railway.ts` (format IaC : `railway.json` ne sont plus lus après le 2026-12-01), CI GitHub, `.gitattributes` (LF pour les fichiers exécutés en conteneur). `WhatsApp-service/` → `services_externes/whatsapp/service/`. Anciennes configs → `archives/deploiement-ancien/` | Compose dev et prod validés (`docker compose config`) ; hadolint sans erreur ; `test_migrations` (base vide → 108 tables, rejouable) ; `test_sauvegardes` |

Suite complète : **261 passés, 0 échec, 1 ignoré** ; inventaire identique.
**Non vérifié ici** : construction et démarrage réels des images. L'environnement de travail n'a pas
accès à Docker Hub, donc ce contrôle est confié au job `docker` de la CI (`ci/demarrage.sh`). Le
frontend non plus (ni typecheck ni build) : son code n'a pas été modifié, hors archivage de
`public/App.tsx` qu'aucun fichier n'importait.
**Reste du lot 0** : réécrire les 17 tests « serveur en ligne » (`tests/archive_serveur_distant/`) en
tests d'intégration autonomes (lot 0b).

## M. Applications nommées dans leur bloc (2026-11-18)

Consigne : `frontend/zayado-frontend`, `frontend/shopify`, `backend/zayado-backend`, etc.

| Changement | Preuve |
|---|---|
| `backend/*` → `backend/zayado-backend/` ; `frontend/*` → `frontend/zayado-frontend/` ; `shopify/` → `frontend/shopify/` ; `vitrine-entreprise/` → `frontend/vitrine-entreprise/`. Même nommage prévu pour `visionact/visionact-backend` et `visionact/visionact-frontend` | Routes identiques (653), inventaire de référence identique, suite complète **261 passés, 0 échec** |
| Chemins mis à jour : amorce Python de `server.py` (racine = deux niveaux plus haut), `.env` local du socle, 7 tests (`parents[3]`), inventaire, scripts `bases_de_donnees/`, `outils_dev/couplage.py`, Dockerfiles, Compose, CI, `.railway/railway.ts`, `.dockerignore`, `.gitignore` | Compose dev et prod validés, hadolint OK, CI relue |
| Scripts Shopify : les chemins relatifs restent justes (`shopify/` et `vitrine-entreprise/` déplacés ensemble). Deux scripts pointaient encore vers `/app/backend` (Emergent) : chemins rendus relatifs | `generer_produits.py` relancé depuis son nouvel emplacement : CSV **identique** |
| `backend/schema_reference.sql` (43 tables, périmé) → `bases_de_donnees/schemas/historique/`. `backend/nettoyage_hostinger.sql` → `archives/bases_de_donnees-dangereux/` : il génère des `DROP` pour toute table hors de ses 43 tables, soit **64 tables actuelles** | LISEZMOI explicatifs |

## N. Séparation des frontends — étape 1 : session commune entre domaines (2026-11-19)

Écart voulu au référentiel (`tests/reference/`), uniquement des **ajouts** :

| Ajout | Accès | Rôle |
|---|---|---|
| `GET /api/auth/espaces` | connecté | adresses des espaces et ceux autorisés au compte (rôle relu en base) |
| `POST /api/auth/transfert` | connecté | code à usage unique (60 s) pour ouvrir un autre domaine Zayado |
| `POST /api/auth/transfert/echange` | public | échange du code contre un jeton, depuis le domaine prévu uniquement (en-tête Origin) |
| `POST /api/auth/deconnexion-globale` | connecté | invalide tous les jetons du compte |
| `GET /api/auth/espaces/publics` | public | adresses des espaces et bascules en cours, sans donnée de compte (ajout de l'étape 3) |
| table `auth_transferts` | — | empreintes SHA-256 des codes, échéance, usage |
| table `sessions_comptes` | — | version de session par compte (déconnexion globale) |

Aucune route, permission, table ni colonne existante modifiée. Jetons déjà émis : toujours valides
(version 0). Sans `URL_ESPACE_ADMIN` / `URL_ESPACE_ENTREPRISE`, les transferts répondent 404 : la
production actuelle n'est pas concernée. Module : `sessions_domaines_ext.py` (contexte `identite_acces`).

## N. Configuration des paiements Mollie / Stripe (2026-11-20)

Écart voulu au référentiel (`tests/reference/`), uniquement des **ajouts** (détail : `docs/backend-zayado/PAIEMENTS-CONFIGURATION.md`) :

| Ajout | Accès | Rôle |
|---|---|---|
| `GET /api/admin/paiements/config` | admin | état des fournisseurs, sans aucune valeur de clé |
| `PUT /api/admin/paiements/{fournisseur}/cles` | admin | clés chiffrées (FERNET_KEY), uniquement si `USER_BD_PAIEMENT_KEYS=true` |
| `DELETE /api/admin/paiements/{fournisseur}/cles` | admin | efface les clés d'un fournisseur inactif |
| `POST /api/admin/paiements/{fournisseur}/tester` | admin | test de connexion réel, mémorisé |
| `POST /api/admin/paiements/activer` | admin | change le fournisseur actif (confirmation, validations, version) |
| `POST /api/stripe/webhook` | public | webhook Stripe, signature vérifiée |
| table `paiements_config` | — | clés chiffrées, mode, dernier test par fournisseur |
| table `paiements_selection` | — | fournisseur actif (une ligne) |
| colonnes `commerce_orders.prestataire`, `.paiement_externe_id` | — | fournisseur et identifiant du paiement (NULL = Mollie) |
| colonnes `abonnements.prestataire`, `.stripe_customer_id`, `.stripe_subscription_id` | — | prélèvement Stripe |
| variables `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `USER_BD_PAIEMENT_KEYS` | — | lues par `services_externes/paiement/identifiants.py` uniquement |

Module : `paiements_ext.py` (contexte `offres_facturation`). Aucune route ni table existante supprimée ;
`/api/integrations/save` refuse désormais les clés de paiement (409).


## O. Configuration des SSO et utilisateurs Marketplace (2026-12-06)

Écart voulu au référentiel (`tests/reference/`), uniquement des **ajouts** :

| Ajout | Accès | Rôle |
|---|---|---|
| `GET /api/admin/sso/config` | admin | source (env/base), chiffrement, état des 6 méthodes par application, sans aucune valeur secrète |
| `PUT /api/admin/sso/{methode}/activation` | admin | active ou désactive une méthode pour une seule application (Marketplace ou Zayado App) |
| `PUT /api/admin/sso/{methode}/identifiants` | admin | identifiants chiffrés (FERNET_KEY), uniquement si `USER_BD_SSO_KEYS=true` |
| `DELETE /api/admin/sso/{methode}/identifiants` | admin | efface les identifiants enregistrés en base |
| `GET /api/admin/marketplace/utilisateurs` | admin Marketplace | liste unifiée (recherche, filtres de profil, pagination) |
| `GET /api/admin/marketplace/utilisateurs/{uid}` | admin Marketplace | fiche : identité, profils, boutique, activité, actions possibles, journal |
| table `sso_methodes` | — | activation par application et identifiants chiffrés par méthode |
| variables `USER_BD_SSO_KEYS`, `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | — | lues par `sso_config_ext.py` uniquement |

Module : `sso_config_ext.py` (contexte `identite_acces`). Aucune route ni table existante supprimée.

## P. Fournisseur d'e-mails global et adresses de retour SSO éditables (2026-12-06)

Écart voulu au référentiel, uniquement des **ajouts** :

| Ajout | Accès | Rôle |
|---|---|---|
| `GET /api/admin/email/config` | admin | fournisseurs (9), modes SMTP / API, état, sans aucune valeur secrète |
| `PUT /api/admin/email/selection` | admin | choisit le service qui envoie tous les e-mails (refusé s'il est incomplet) |
| `PUT /api/admin/email/{fournisseur}/identifiants` | admin | identifiants chiffrés (FERNET_KEY), uniquement si `USER_BD_EMAIL_KEYS=true` (false si absente ou vide) |
| `DELETE /api/admin/email/{fournisseur}/identifiants` | admin | efface les identifiants d'un fournisseur non utilisé |
| `POST /api/admin/email/tester` | admin | e-mail d'essai vers l'administrateur connecté |
| table `email_config` | — | choix du fournisseur et identifiants par fournisseur |
| champs `retour_app`, `retour_stockage`, `retour_marketplace` de `sso_methodes` | — | adresses de retour OAuth éditables (dans `champs_publics`, aucune colonne ajoutée) |

Module : `email_config_ext.py` (contexte `notifications`). `send_email` passe par le fournisseur choisi ;
sans choix, comportement historique (Brevo puis relais Emergent). Aucune route ni table existante supprimée.

## Q. E-mails par application : paramètres, templates versionnés, journal (2026-12-06)

Admin › Paramètres › **Configuration des e-mails** : quatre onglets — Fournisseur (global), Marketplace Email Settings,
Zayado App Email Settings (chacun : Paramètres + Email Templates), Journal des envois.

- **Fournisseur global** (`email_config_ext`) : identifiants saisis une fois (serveur si `USER_BD_EMAIL_KEYS` est absente,
  vide ou false ; base chiffrée FERNET si true, pris en compte sans redéploiement). Nouveau : `POST /api/admin/email/verifier`
  (connexion et authentification sans envoi, statut mémorisé et effacé quand les identifiants changent).
- **Par application** (`email_modeles_ext`, contexte notifications) : `email_app_parametres` (nom / adresse d'expédition,
  Reply-To, langue par défaut, durée du lien magique 5–1440 min, logo), `email_modeles` (brouillon, unique par
  application + identifiant + langue), `email_modele_versions` (publication, restauration), `email_journal`.
  Toutes les routes portent l'application (`/api/admin/email/apps/{marketplace|app}/…`) et filtrent dessus : un template
  d'une application renvoie 404 dans l'autre. Duplication uniquement dans la même application (copie ou autre langue).
- **Contrôles à l'enregistrement** : variables connues seulement, `{{lien}}` obligatoire pour `lien_magique`, et rendu passé
  au contrôle de sécurité des e-mails existant (`_assert_safe_email` : liens https, pas de formulaire…).
- **Lien magique** : template publié de l'application d'origine (sinon texte d'origine du code, inchangé), durée propre
  à chaque application (15 min par défaut), jeton `secrets.token_urlsafe(32)` à usage unique. Les interrupteurs
  Marketplace / Zayado App restent dans la Configuration des SSO, sans changement.
- **Journal** : chaque appel de `send_email` (tous modules) est journalisé (application, type, destinataire, fournisseur,
  statut, identifiant du message, erreur) ; les liens sont masqués dans les erreurs ; aucun secret ni jeton.
- SQL Hostinger : `bases_de_donnees/schemas/migrations_manuelles/2026-12-06_emails_par_application.sql` (4 tables, après
  `2026-12-06_fournisseur_emails.sql`).

## R. Shopify désactivable : MARKETPLACE_ACTIVE_Shopify (2026-12-06)

- Variable d'environnement `MARKETPLACE_ACTIVE_Shopify` (true/false), **false si absente ou vide**. Lue par `services_partages/socle/fonctionnalites.py` (`shopify_actif()`).
- À false, côté serveur : toutes les routes Shopify (`/api/**/shopify…`, webhooks, `/api/vendeur/commandes`) répondent 404 avant même l'authentification, y compris pour un admin ; `shopify_pret` est faux même avec des identifiants ; la publication d'un produit vendeur va sur la Marketplace Zayado seule ; le branchement Shopify disparaît des diagnostics.
- `GET /api/fonctionnalites` (public, sans secret) renvoie `{"shopify": bool}` ; les interfaces (Admin, App, espace vendeur, Mon compte) masquent onglet Déploiement, branchement, commandes, recopie des prix/articles/témoignages et textes Shopify.
- Aucune migration SQL. Les pages légales qui citent Shopify comme prestataire sont laissées telles quelles.
- Tests : `tests/test_shopify_desactive.py` ; les tests Shopify existants activent la variable.

## S. Menu Admin : fin de la section « Technique » (2026-12-06)

- « Branchements & clés » et « Compte démo » passent dans Paramètres.
- « Journal des actions » devient une page à deux onglets : Journal des actions et Logs applicatifs. L'ancien lien `?onglet=logs` ouvre le Journal sur l'onglet Logs.
- Droits d'accès inchangés (mêmes écrans, mêmes routes serveur).

## T. Offre Marketplace : services, catégories, boutiques multiples, clients, messagerie (2026-12-06)

- Module `marketplace_offre_ext.py` (6 tables : marketplace_categories, marketplace_boutiques, marketplace_clients_notes,
  marketplace_options_vendeur, marketplace_conversations, marketplace_messages) ; colonnes ajoutées (NULL) :
  vendor_products.type_offre / categorie_id / boutique_id / service, marketplace_lignes.boutique_id / type_offre.
  SQL : `bases_de_donnees/schemas/migrations_manuelles/2026-12-06_marketplace_offre.sql`.
- Services : même table que les produits (type « service »), sans stock ni frais de port ; suivi « en cours » / « réalisé ».
- Catégories administrées par les ADMIN Marketplace (2 niveaux, type produit / service / tous) ; l'ancien rayon texte reste lu.
- Boutiques : 0 à N par vendeur ; l'ancienne boutique (nom du profil) devient la principale, même slug ; commandes
  regroupées par boutique.
- Clients du vendeur : calculés depuis les ventes payées et les conversations ; e-mail jamais montré ; notes et étiquettes.
- Messagerie directe : option payante par vendeur, activée par un ADMIN Marketplace (pas de paiement réel pour l'instant),
  rafraîchissement toutes les 5 s, 20 messages par minute au plus.

## U. Catégories filtrées et prise de rendez-vous pour les services (2026-12-06)

- Catégories (Admin › Marketplace, ADMIN Marketplace) : filtre Toutes / Produits / Services, description éditable ;
  une catégorie « tous » apparaît dans les deux filtres.
- Service réservable : case « Prise de rendez-vous en ligne » sur la fiche (durée obligatoire, prévenance en heures,
  horizon en jours). Module `marketplace_rdv_ext` : disponibilités hebdomadaires, absences, rendez-vous.
- Espace vendeur (App) : onglet « Rendez-vous » (horaires de la semaine, absences, rendez-vous à venir / passés,
  annulation avec motif envoyé au client, « réalisé »). Le client y apparaît en « Prénom N. », jamais par son e-mail.
- Vitrine : sur une fiche réservable, le choix du créneau remplace « Ajouter au panier » (les autres boutons renvoient
  à la fiche). Le créneau est gardé 30 min, la ligne de panier le porte jusqu'à la commande, confirmé au paiement,
  libéré en cas d'échec. Page « Mes rendez-vous » (/account/appointments) avec annulation dans le délai.
- SQL Hostinger : `bases_de_donnees/schemas/migrations_manuelles/2026-12-06_marketplace_rendez_vous.sql`
  (après `2026-12-06_marketplace_offre.sql`).
- Limite locale : Mollie (mode test) refuse un webhook en localhost, le paiement d'essai ne peut pas aller au bout en
  local ; la confirmation au paiement est couverte par `tests/test_marketplace_rdv.py`.

## V. Corrections de l'audit fonctionnel du 10/12/2026 (2026-12-18)

- Inventaire : +18 routes et 2 tables du Page Builder (2026-12-08, référentiel non mis à jour à l'époque) et
  +6 routes, 2 tables ci-dessous. Référentiel régénéré (837 routes, 147 tables).
- Tableaux Vision (VIS-02, perte de données) : `PUT /api/vision/board` et `PUT /api/vision/partages/{cle}` refusent (409)
  de vider un tableau qui contient des cartes sans `vider: true` ; une clé de tableau inconnue n'écrit plus dans le
  premier tableau (« elan » garde son comportement historique) ; avant chaque suppression de cartes, la version
  précédente va dans `vision_board_historique` (30 par tableau) : `GET /api/vision/boards/{cle}/historique`,
  `POST …/historique/{id}/restaurer`. L'interface n'enregistre plus rien quand le chargement a échoué.
- Base de données (GÉN-01) : pool MySQL sans connexions de débordement, LIFO, recyclage 30 min ; 503
  « base_indisponible » au lieu de 500 quand la base sature (limite horaire Hostinger).
- IA (GÉN-19) : état du dernier vrai appel (clé refusée, crédit épuisé, modèle introuvable…) dans les diagnostics et
  `/api/ia/statut` ; `POST /api/admin/diagnostics/ia/tester` ; message clair au lieu de « Réponse locale de repli ».
- Mode maintenance par application (`maintenance_ext`, table `maintenance_applications`) : voir le module.
- SQL Hostinger : `bases_de_donnees/schemas/migrations_manuelles/2026-12-18_vision_historique_maintenance.sql`.
