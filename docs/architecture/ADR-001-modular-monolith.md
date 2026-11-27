# ADR-001 — Zayado vers un Modular Monolith « Enterprise-Ready »

- **Statut** : accepté — lots 1, 2, 4 et arborescence globale (§9) appliqués le 2026-11-17 (non déployés, non commités)
- **Point de départ** : `docs/architecture/ARCHITECTURE.md` (carte vérifiée) et `docs/AUDIT-REFONTE-2026-06.md` (lots précédents)
- **Mesuré sur le code**, pas sur l'arborescence : chiffres reproductibles avec `tests/test_architecture.py`

## 1. Contexte : ce qui bloque réellement l'évolution

Le produit fonctionne et il est déjà découpé en fichiers (58 modules `*_ext.py`). Le problème n'est
pas l'absence de découpage, c'est **la façon dont les modules communiquent** :

1. **Un espace de noms global partagé tient lieu de contrat.** Chaque module reçoit `globals()` de
   `server.py` (`install_x(g)`), y lit ce dont il a besoin et y publie ses propres symboles.
   Mesure : 189 symboles distincts lus, 146 publiés par les modules, 3 symboles **remplacés** par un
   module plus tardif (`_client_llm`, `_acces_actif`, `_activer_parrainage`).
2. **Les dépendances sont invisibles et circulaires.** Rattachés à leurs domaines, les modules
   donnent 46 dépendances entre contextes métier. Un bloc de **15 modules** forme un seul cycle
   (commerce, organisation, notifications, relances, actualité, mindset, rituels, Ma Foi, prix,
   Shopify, vendeur, Apollo, reprise, entreprise, revue). Un second cycle relie
   `agent_business_ext` et `agents_perso_ext`.
3. **Le noyau dépend de ses modules.** `server.py` lit 28 symboles des modules via
   `globals().get(...)`, dont `_espace_pour_requete`, `_acces_actif` et `_compte_bloque` dans le
   middleware d'authentification. La sécurité dépend donc de l'ordre d'installation.
4. **L'ordre d'installation était implicite** : 58 paires import + appel, sans rattachement à un
   domaine métier.

Conséquence : chaque nouvelle fonctionnalité peut se brancher sur n'importe quel symbole, et aucun
outil ne le signale. Le coût d'une modification augmente avec chaque module ajouté.

### Constats annexes (vérifiés)

| Sujet | Constat | Risque |
|---|---|---|
| Multi-tenant | Le « tenant » est l'identifiant de travail `_uid()`. En espace Pro, le middleware le remplace par l'`org_id`. Les données sont filtrées par `user_id == _uid()` (environ 520 occurrences). | Une requête qui oublie le filtre expose les données d'un autre compte. Aucune protection centrale. |
| IA | `reprise_conseil_ext` remplace `_client_llm` (choix du modèle selon l'offre). `emails_ia`, `newsletters`, `journal` et `revue_auto` ont copié l'ancienne version à leur installation, avant ce remplacement. | La **revue de la semaine du Copilote** (côté client) n'applique pas le modèle prévu par l'offre. Voir §7 pour la décision. |
| Mise à l'échelle | Les boucles de fond (`asyncio.create_task`) tournent dans le processus web. Les caches mémoire (espace Pro 30 s, dernière activité, échecs de connexion) existent séparément sur chaque instance. 7 modules respectent `RUN_CRONS`. Les rappels d'abonnement (`commerce_ext`) ont leur propre variable. | Avec 2 instances : tâches de fond lancées deux fois, limite de tentatives de connexion contournable. **Aujourd'hui, une seule instance est sûre.** |
| Schéma | `create_all`, `_reparer_schema_sync` et `ALTER TABLE` au démarrage. Pas d'outil de migration versionné. MySQL en production, SQLite en local et en test. | Pas de retour arrière possible. Écarts de schéma entre environnements. |
| Sécurité | JWT HS256 valable 30 jours, stocké dans `localStorage`, non révocable. Secrets encore présents dans l'historique Git (rotation en attente depuis l'audit). Sans `FERNET_KEY`, les jetons sont stockés en clair. | Une session volée reste valable 30 jours. Exposition des clés Shopify, Mollie et Brevo. |
| Tests | 17 tests rangés dans `backend/tests/` visent un serveur en ligne (`localhost:8001` ou l'ancienne URL Emergent). Ils échouent dans la suite autonome. | Ces échecs habituels masquent les vrais. |
| Frontend | Deux clients API (`lib/api.ts` typé, `zy/lib/kairosApi.js`) et une quinzaine d'appels `fetch` directs. Deux générations de code : `zy/` (JSX, portage CRA) et `pages/` (TS). | Gestion des 401 et des en-têtes d'espace incohérente selon l'écran. |
| CI | Aucune. Railway construit directement. | Une régression part en production sans contrôle. |

## 2. Décision

Garder **un seul déployable** (FastAPI + React, sur Railway) et le transformer en
**Modular Monolith par contextes métier**. Trois règles :

1. **Chaque module appartient à un contexte métier déclaré.** C'est le rôle de `modules_registre.py`.
2. **Un contexte n'en appelle un autre que par un contrat explicite** : un module Python importable,
   plus des événements internes pour les réactions. Plus de lecture de `g[...]` entre contextes.
3. **Les dépendances vont dans un seul sens** (§5). Un garde-fou automatique en empêche la dégradation.

### 2.1 État final visé : plus d'espace global du tout

Le registre (`modules_registre.py`) et l'appel `install_x(g)` sont une **étape de transition**, pas la cible.
La cible est atteinte quand :

- **aucun module ne reçoit `g`**. Le garde-fou `LECTURES_G_MAX` est à 0 partout, puis la signature
  `install_x(g)` disparaît ;
- **chaque contexte est un package autonome** `modules/<contexte>/`. Il contient ses modèles (`infra`),
  ses règles (`domaine`), ses cas d'usage (`application`), son propre `APIRouter` (`api`) et un
  `contrat.py` ;
- **`server.py` est seulement la racine de composition**. Il crée l'application, pose les middlewares,
  inclut les routeurs des modules dans un ordre fixé et ne contient plus de logique métier ;
- le registre ne garde que cet ordre d'inclusion des routeurs. Ce n'est plus un espace partagé.

### 2.2 Ce qu'est un contrat entre contextes

- `modules/<contexte>/contrat.py` est **la seule chose qu'un autre contexte a le droit d'importer**.
- Il expose des fonctions aux paramètres explicites (session, identifiants). Elles renvoient des
  objets simples (dataclasses), **jamais les modèles ORM** du contexte.
- Pour réagir à un événement d'un autre contexte (une victoire, une vente, une inscription), on
  s'abonne à un événement interne (`socle/evenements.py`) au lieu d'appeler le contexte.
- Un point d'extension n'est créé que pour remplacer une **surcharge cachée qui existe déjà**. Exemple :
  `espace_pro_ext` remplace aujourd'hui `_acces_actif`. Il devient un fournisseur déclaré par
  `offres_facturation` (« qui paie pour cet espace ? »), que `organisation_entreprise` implémente.
  Aucun point d'extension n'est créé par précaution.

Pas de microservices, pas de nouveau moteur de messages, pas de passage à PostgreSQL, pas de Redis
tant qu'une seule instance tourne. Chacune de ces technologies sera justifiée par un besoin mesuré
(§6), pas par la vision cible.

## 3. Contextes métier réels (bounded contexts)

Ils sont déduits des routes, des tables et des écrans existants. La vision générique a été adaptée :
il n'existe pas de « Marketplace » au sens catalogue multi-vendeurs, ni de module « Analytics » séparé.

| Type | Contexte (`clé`) | Modules actuels | Rôle |
|---|---|---|---|
| **Cœur** | `pilotage_perso` | vision_plus, gamification, victoires, revue_auto, processus, pilotage, documents, uploads + cœur de `server.py` (Vision, Copilote, tâches, idées) | Ce que le client paie : piloter sa vie d'entrepreneur |
| **Cœur** | `reprise_cession` | reprise_conseil, cession, apollo, radar_signaux | Parcours de reprise (Testez votre projet, Conseil des 5, Radar) |
| **Cœur** | `organisation_entreprise` | organisation, equipe_collab, demandes_collaborateur, entreprise, entreprise_installation, entreprise_source, entreprise_sheet, entreprise_assistant | Espace Entreprise : l'organisation est le **tenant** B2B |
| Support | `offres_facturation` | commerce, prix | Offres, abonnements, droits payants, Mollie. Regroupe « Commerce » et « Plans & Entitlements » : un seul modèle d'abonnement |
| Support | `agents_ia` | agent_business, agents_perso, agent_missions | Agents configurés par le client |
| Support | `bien_etre` · `ma_foi` | mindset, rituels, rappels, diagnostic · foi | Données personnelles sensibles, **jamais partagées en espace Pro** |
| Support | `marketplace` | part2 (à scinder), shopify, vendeur_dokan, boutique_installation | Vendeurs et boutique Shopify |
| Support | `acquisition_marketing` | tunnel_zayado, newsletters, emails_ia, journal, carrousel, marque | Tunnels, contenus, marque |
| Générique | `identite_acces` | sso, comptes_admin, compte_demo, espace_pro + auth de `server.py` | Connexion, rôles, résolution de l'espace (tenant) |
| Générique | `notifications` | notifications, push, canaux, relances, actualite, onboarding | Cloche, push, WhatsApp/Telegram, relances |
| Générique | `integrations` | shopify_auth, connexions_vault, trello, teams, crm | Connecteurs vers les fournisseurs |
| Générique | `administration` | admin_plus, app_logs, diagnostics | Console d'exploitation |
| Socle | *(à créer)* `socle/` | aujourd'hui dans `server.py` | Config, base de données, contexte d'authentification et d'espace, client IA, e-mail, chiffrement, événements |

## 4. Structure cible (progressive)

```
backend/
  socle/                      # noyau partagé, sans logique métier
    config.py  db.py  securite.py (JWT, rôles, contexte uid/espace)  ia.py  email.py  evenements.py
  modules/
    offres_facturation/
      contrat.py              # SEULE porte d'entrée pour les autres contextes (fonctions typées)
      domaine.py              # règles pures : droits par offre, expiration, prix — testables sans base
      api.py                  # routes FastAPI (validation, codes HTTP)
      infra.py                # tables SQLAlchemy, adaptateur Mollie
    organisation_entreprise/ …
  modules_registre.py         # ordre d'installation + contexte de chaque module
  server.py                   # assemble l'application : socle + registre + middlewares
```

Les quatre couches (`domaine`, `application`, `api`, `infra`) ne sont créées **que pour les contextes
qui ont de vraies règles métier** : facturation, organisation/tenant, reprise, et le cœur du
pilotage. Un contexte simple (carrousel, Teams) reste un seul fichier avec un `contrat.py`. Découper
un CRUD de 50 lignes en 4 fichiers n'apporterait rien.

## 5. Sens des dépendances autorisées

```
administration ──► (tout, en lecture)
cœur & support ──► contrat.py des autres contextes ──► génériques ──► socle
génériques (notifications, integrations, identite_acces) ──► socle uniquement
socle ──► rien (ni contexte, ni module)
```

Aujourd'hui, les génériques dépendent du cœur : par exemple `notifications → bien_etre`, car les
relances lisent le mindset. La correction se fait par **inversion** : le cœur publie un événement ou
fournit un « fournisseur de relances ». Les notifications n'ont plus à connaître le mindset.

## 6. Feuille de route (lots petits, testés, réversibles)

Chaque lot conserve les 653 routes et les 107 tables. Il est validé par `outils_dev/routes_snapshot.py`
et la suite complète.

| # | Lot | Gain | Critère d'acceptation |
|---|---|---|---|
| **1** | ✅ Registre des modules par contexte + garde-fou d'architecture (cliquet) | Dépendances visibles, dégradation bloquée | Fait : routes identiques, 249 tests passent, mêmes 17 échecs liés au serveur en ligne qu'avant |
| **2** | ✅ Ranger les 4 fichiers de tests « serveur en ligne » (17 tests) dans `tests/archive_serveur_distant/` | Suite verte et fiable | Fait : **253 passés, 0 échec** |
| 3 | CI GitHub Actions : tests backend + `yarn typecheck` + build avant chaque déploiement | Plus de régression en production | Une PR rouge bloque le déploiement |
| **4** | ✅ **Socle** `socle/` (`config`, `db`, `temps`, `contexte`). `server.py` ré-exporte les mêmes objets, et 57 modules sur 58 importent désormais le socle directement | Fin de la dépendance à `server.py` pour la technique | Fait : lectures de `g` **741 → 483**, 0 symbole du socle lu dans `g` (sauf `emails_ia_ext`, voir §8) |
| 4b | `emails_ia_ext` : son test lui fournit un espace isolé. Réécrire ce test avec la base de test commune, puis importer le socle | Dernière exception levée | `LECTURES_SOCLE_ACCEPTEES` vide |
| 4c | **Modèles d'identité** (`User`, `LoginToken`, `UserConnection`) sortis de `server.py` vers `modules/identite_acces/` (mêmes tables). Prérequis des contrats : 27 modules lisent `User` | Les contrats peuvent typer leurs dépendances sans passer par `server` | `User` absent des lectures de `g` |
| 5 | **`socle/ia.py`** : un seul client IA, dont le choix du modèle selon l'offre (aujourd'hui dans `reprise_conseil_ext`) | Casse le gros cycle (15 modules dépendent de reprise via `_client_llm`) et corrige l'incohérence de la revue | Surcharge `_client_llm` retirée du cliquet |
| 6 | **Contrat `offres_facturation`** (`acces_actif`, `abonnement_actif`, `titulaire_equipe`) + test de contrat. `Abonnement`, `EquipeMembre` et les règles d'accès sortent de la fonction d'installation. La surcharge d'`espace_pro_ext` devient le fournisseur déclaré « qui paie pour cet espace ? » (§2.2) | Le paywall et le middleware ne lisent plus `globals()` | `server.py` n'a plus de `globals().get("_acces_actif")`, surcharge retirée du cliquet |
| 6b | **Un `APIRouter` par module** au lieu de `g["api"]` (lu par 55 modules), inclus dans l'ordre du registre. Il faut d'abord rendre `routes_snapshot.py` sensible à l'ordre, car l'ordre de déclaration décide quelle route répond quand deux chemins se recouvrent | La couche présentation de chaque module devient autonome | `api` absent des lectures de `g`, ordre des routes identique |
| 7 | **Événements internes** (`socle/evenements.py`, synchrone, en processus) : `notifier` devient un abonné | Notifications indépendantes du cœur | Les dépendances `notifications → cœur` disparaissent du cliquet |
| 8 | **Isolation des données** : helper `filtre_espace(Model)` + test qui vérifie que chaque requête sur une table à `user_id` passe par lui (contexte par contexte) | Protection centrale contre les fuites entre comptes ou entreprises | Couverture 100 % sur `organisation_entreprise` et `agents_ia` |
| 9 | **Migrations versionnées** (Alembic) : schéma de référence = MySQL de production, puis l'auto-réparation devient optionnelle | Migrations réversibles et traçables | `alembic upgrade head` sur une copie de production |
| 10 | Frontend : un seul client API (`lib/api.ts`), dossiers alignés sur les contextes, plus de `fetch` direct | Gestion cohérente de la session et de l'espace | 0 `fetch(` hors du client |
| 11 | Sessions : JWT court + rafraîchissement + révocation ; rotation des secrets | Session volée limitée à quelques minutes | Voir §7 |
| 12 | *Si* plus d'une instance : un worker dédié aux tâches de fond (`RUN_CRONS=1` sur une seule instance), Redis pour la limite de connexion et les caches | Mise à l'échelle horizontale | Test de charge à 2 instances sans double envoi |

Les lots 4 à 8 se font **contexte par contexte**, en commençant par `offres_facturation` (le plus lu)
et `organisation_entreprise` (le tenant). On déplace les fichiers vers `modules/<contexte>/` seulement
une fois que leurs lectures de `g` sont remplacées par des imports explicites.

## 7. Décisions qui vous reviennent

1. **Rotation des secrets** (`JWT_SECRET`, Shopify, Mollie, Brevo) : toujours en attente. Renouveler
   `JWT_SECRET` déconnecte tous les utilisateurs.
2. **Modèle IA de la revue de la semaine** : elle utilise aujourd'hui le client IA de base, pas celui
   de l'offre. C'est peut-être un choix d'économie, ou un oubli. Le lot 5 doit savoir lequel conserver.
3. **Nombre d'instances Railway** : tant qu'il n'y en a qu'une, le lot 12 n'est pas nécessaire.

## 8. Comment travailler avec le garde-fou

- Nouveau module : l'ajouter dans `modules_registre.MODULES`, avec son contexte, à la bonne place
  dans l'ordre.
- `tests/test_architecture.py` échoue si :
  - une **nouvelle** dépendance entre contextes apparaît ;
  - un nouveau cycle apparaît ;
  - un module remplace un symbole publié par un autre ;
  - `server.py` installe à nouveau un module en direct.
- Le test échoue aussi quand une dette **disparaît** : il faut alors la retirer de la liste. La liste
  ne peut que rétrécir.
- Pour l'introspection : `modules_registre.SYMBOLES_PUBLIES` et `modules_registre.SURCHARGES`.
- `LECTURES_G_MAX` fixe, module par module, le nombre de symboles encore lus dans `g`. Le test échoue
  si ce nombre monte. Il échoue aussi s'il baisse sans que la valeur soit mise à jour : chaque progrès
  est donc enregistré.
- Le socle (`socle/`) n'importe jamais `server`, le registre ni un module métier. Les objets
  ré-exportés par `server.py` sont **les mêmes** (identité vérifiée par un test).
- Nouveau code : `from socle.db import Base, get_db`, `from socle.temps import utcnow`,
  `from socle.contexte import uid_courant`. Ne jamais écrire `g["Base"]`.

## 9. Arborescence globale en 7 blocs (2026-11-17)

Le squelette demandé (01 Frontend, 02 Backend Zayado, 03 VisionAct, 04 Bases de données, 05 Services
partagés, 06 Services externes, 07 Infrastructure & sécurité) est appliqué **à trois niveaux, sans
déplacer ce qui est déployé** :

1. **Dépôt.** `backend/`, `frontend/`, `WhatsApp-service/` et `shopify/` restent à la racine : les
   « Root Directory » de Railway, l'aperçu Emergent et les scripts Shopify en dépendent (choix validé).
   La carte des 7 blocs est dans le `README.md` de la racine. Les documents de la racine sont rangés
   dans `docs/<bloc>/`. L'ancien README de la racine était une copie du guide Shopify : il est remplacé
   par la carte, et `shopify/README.md` reçoit la version la plus récente du point 10.
2. **Code.** Chaque contexte appartient à une application, selon
   `modules_registre.APPLICATION_DU_CONTEXTE` : `zayado`, `visionact`, `services_partages` ou
   `services_externes`. Nouveau contexte `radar` : Apollo et les signaux du Radar sortent de
   `reprise_cession`, car le Radar est une fonction de VisionAct et la reprise un service Zayado.
3. **Données.** Chaque table a une application propriétaire. Pour les tables encore déclarées dans
   `server.py`, le propriétaire est indiqué dans `CONTEXTE_DES_TABLES_DU_NOYAU`. L'inventaire est
   généré par `outils_dev/cartographie.py` dans `docs/bases-de-donnees/`.

**VisionAct : séparation dans le code d'abord** (choix validé). Le garde-fou
`test_aucune_nouvelle_dependance_entre_applications` mesure les liens qui empêchent encore VisionAct
d'être autonome. Ces liens ne peuvent que diminuer. Presque tous tombent avec le **lot 5** (client IA
hors de `reprise_conseil_ext`) et le **lot 6** (contrat des droits d'accès). La séparation physique
(base propre, connexion par le SSO Zayado, service Railway dédié) ne démarre qu'une fois ces liens à
zéro. Détail : `docs/visionact/README.md`.

Le **déplacement physique** des fichiers du backend dans des packages par application
(`backend/zayado/…`, `backend/visionact/…`) se fera contexte par contexte. Un fichier ne bouge qu'une
fois qu'il ne lit plus `g`, avec mise à jour de ses imports et de ses tests dans le même lot. Le faire
d'un bloc toucherait 52 imports et 118 références textuelles (tests qui ouvrent les fichiers).
