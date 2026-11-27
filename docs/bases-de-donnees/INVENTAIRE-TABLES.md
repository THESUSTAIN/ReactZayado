# 04 — Bases de données : inventaire des tables par application

> Fichier **généré** par `bases_de_donnees/outils/cartographie.py` : ne pas modifier à la main.
> Le propriétaire de chaque table vient de `backend/modules_registre.py` ; le garde-fou
> `tests/test_architecture.py` échoue si une table n'a pas de propriétaire.

Aujourd'hui **une seule base** sert Zayado et VisionAct : MySQL en production (`DATABASE_URL` sur Railway),
SQLite en local (`backend/kairos.db`) et en test. Les tables sont rangées ci-dessous par application
propriétaire : c'est le découpage de la future séparation de la base VisionAct (ADR-001 §9).

**107 tables SQLAlchemy** + la table générique `documents` (28 collections).

## 02 — Backend Zayado : offres, paiements, marketplace, acquisition, reprise, administration — 36 tables

### `acquisition_marketing` — Tunnel Zayado, newsletters, e-mails IA, Journal, carrousel login, marque

| Table | Déclarée dans | Modèle |
|---|---|---|
| `accueil_choix` | `server.py` | `AccueilChoix` |
| `carrousel_medias` | `carrousel_ext.py` | `CarrouselMedia` |
| `emails_ia_brouillons` | `emails_ia_ext.py` | `EmailBrouillon` |
| `incoming_newsletters` | `newsletters_ext.py` | `IncomingNewsletter` |
| `journal_articles` | `journal_ext.py` | `ArticleJournal` |
| `journal_reglages` | `journal_ext.py` | `JournalReglage` |
| `leads` | `server.py` | `Lead` |
| `marque_params` | `marque_ext.py` | `MarqueParams` |
| `prepared_newsletters` | `newsletters_ext.py` | `PreparedNewsletter` |
| `roadmap_public` | `server.py` | `RoadmapPublic` |
| `site_contents` | `carrousel_ext.py` | `SiteContent` |
| `temoignages` | `journal_ext.py` | `Temoignage` |
| `tunnel_prospects` | `tunnel_zayado_ext.py` | `TunnelProspect` |

### `administration` — Console admin, journaux applicatifs, diagnostics de la plateforme

| Table | Déclarée dans | Modèle |
|---|---|---|
| `acces_equipe` | `admin_plus_ext.py` | `AccesEquipe` |
| `admin_actions` | `admin_plus_ext.py` | `AdminAction` |
| `app_logs` | `app_logs_ext.py` | `AppLog` |

### `marketplace` — Vendeurs, produits, commandes Shopify, espace vendeur, installation de la boutique

| Table | Déclarée dans | Modèle |
|---|---|---|
| `shopify_orders` | `shopify_ext.py` | `ShopifyOrder` |
| `vendeur_commissions_ventes` | `vendeur_dokan_ext.py` | `VendeurCommissionVente` |
| `vendeur_parametres` | `vendeur_dokan_ext.py` | `VendeurParametre` |
| `vendeur_reversements` | `vendeur_dokan_ext.py` | `VendeurReversement` |
| `vendeur_suivis` | `vendeur_dokan_ext.py` | `VendeurSuivi` |
| `vendor_images` | `part2_ext.py` | `VendorImage` |
| `vendor_products` | `part2_ext.py` | `VendorProduct` |
| `vendor_profiles` | `part2_ext.py` | `VendorProfile` |
| `vision_images` | `part2_ext.py` | `VisionImage` |

### `offres_facturation` — Offres, abonnements, droits d'accès payants, commandes et paiements Mollie, grille de prix

| Table | Déclarée dans | Modèle |
|---|---|---|
| `abonnements` | `commerce_ext.py` | `Abonnement` |
| `commerce_orders` | `commerce_ext.py` | `CommerceOrder` |
| `equipe_membres` | `commerce_ext.py` | `EquipeMembre` |
| `prix_reglages` | `prix_ext.py` | `PrixReglage` |
| `promo_codes` | `server.py` | `PromoCode` |
| `referrals` | `server.py` | `Referral` |

### `reprise_cession` — Accompagnement Zayado à la reprise et à la cession d'entreprise, Conseil des 5

| Table | Déclarée dans | Modèle |
|---|---|---|
| `cession_dossiers` | `cession_ext.py` | `CessionDossier` |
| `cession_suivi` | `cession_ext.py` | `CessionSuivi` |
| `conseil_resultats` | `reprise_conseil_ext.py` | `ConseilResultat` |
| `reprise_rdv` | `reprise_conseil_ext.py` | `RepriseRdv` |
| `reprise_simulations` | `reprise_conseil_ext.py` | `RepriseSimulation` |

## 03 — VisionAct : l'application app.zayado.net (pilotage, Vision Board, Copilote, entreprise…) — 62 tables

### `agents_ia` — Agent Business, « Mes agents », missions d'agents

| Table | Déclarée dans | Modèle |
|---|---|---|
| `agent_missions` | `agent_missions_ext.py` | `AgentMission` |
| `agents_business` | `agent_business_ext.py` | `AgentBusiness` |
| `agents_perso` | `agents_perso_ext.py` | `AgentPerso` |
| `agents_perso_messages` | `agents_perso_ext.py` | `AgentPersoMessage` |
| `chatbot_publications` | `agents_perso_ext.py` | `ChatbotPublication` |

### `bien_etre` — Mindset, rituels, pauses, diagnostic d'équilibre

| Table | Déclarée dans | Modèle |
|---|---|---|
| `diagnostics` | `diagnostic_ext.py` | `Diagnostic` |
| `mindset_entrees` | `mindset_ext.py` | `MindsetEntree` |
| `mindset_lettres` | `mindset_ext.py` | `MindsetLettre` |
| `mindset_parcours` | `mindset_ext.py` | `MindsetParcours` |
| `rappels` | `rappels_ext.py` | `Rappel` |
| `rituels_faits` | `rituels_ext.py` | `RituelFait` |

### `ma_foi` — Ma Foi (TheSustain) : données personnelles, mur de prière, cercle

| Table | Déclarée dans | Modèle |
|---|---|---|
| `foi_etat` | `foi_ext.py` | `FoiEtat` |
| `foi_posts` | `foi_ext.py` | `FoiPost` |
| `foi_reponses` | `foi_ext.py` | `FoiReponse` |
| `foi_signalements` | `foi_ext.py` | `FoiSignalement` |
| `foi_soutiens` | `foi_ext.py` | `FoiSoutien` |

### `organisation_entreprise` — Organisation du client, équipe, collaborateurs, Espace Entreprise (SheetFlow, Drive)

| Table | Déclarée dans | Modèle |
|---|---|---|
| `demandes_collaborateur` | `demandes_collaborateur_ext.py` | `DemandeCollaborateur` |
| `ent_absences` | `entreprise_ext.py` | `EntAbsence` |
| `ent_chronos` | `entreprise_assistant_ext.py` | `EntChrono` |
| `ent_commentaires` | `entreprise_ext.py` | `EntCommentaire` |
| `ent_contrats` | `entreprise_ext.py` | `EntContrat` |
| `ent_fiches` | `entreprise_ext.py` | `EntFiche` |
| `ent_journal` | `entreprise_ext.py` | `EntJournal` |
| `ent_membres` | `entreprise_ext.py` | `EntMembre` |
| `ent_pieces` | `entreprise_ext.py` | `EntPiece` |
| `ent_planning` | `entreprise_ext.py` | `EntPlanning` |
| `ent_presence` | `entreprise_ext.py` | `EntPresence` |
| `ent_reglages` | `entreprise_ext.py` | `EntReglage` |
| `ent_remunerations` | `entreprise_ext.py` | `EntRemuneration` |
| `ent_suivi_temps` | `entreprise_assistant_ext.py` | `EntSuiviTemps` |
| `ent_temps` | `entreprise_ext.py` | `EntTemps` |
| `ent_types_pieces` | `entreprise_ext.py` | `EntTypePiece` |
| `ent_versements` | `entreprise_ext.py` | `EntVersement` |
| `equipe_commentaires` | `equipe_collab_ext.py` | `EquipeCommentaire` |
| `equipe_idees_partagees` | `equipe_collab_ext.py` | `EquipeIdeePartage` |
| `equipe_idees_prises` | `equipe_collab_ext.py` | `EquipeIdeePrise` |
| `organisations` | `organisation_ext.py` | `Organisation` |

### `pilotage_perso` — Cœur produit : Vision Board, Copilote, objectifs, tâches, victoires, revue, documents

| Table | Déclarée dans | Modèle |
|---|---|---|
| `balance_wheel_data` | `server.py` | `BalanceWheelData` |
| `copilote_decisions` | `server.py` | `CopiloteDecision` |
| `fichiers` | `uploads_ext.py` | `Fichier` |
| `ia_cache` | `pilotage_ext.py` | `IaCache` |
| `idees` | `server.py` | `Idee` |
| `processus_data` | `processus_ext.py` | `ProcessusData` |
| `revues_hebdo` | `server.py` | `RevueHebdo` |
| `saved_articles` | `server.py` | `SavedArticle` |
| `vision_balance` | `server.py` | `VisionBalance` |
| `vision_board_collabs` | `vision_plus.py` | `VisionBoardCollab` |
| `vision_board_data` | `server.py` | `VisionBoardData` |
| `vision_board_spaces` | `server.py` | `VisionBoardSpace` |
| `vision_chat_messages` | `server.py` | `VisionChatMessage` |
| `vision_checkins` | `server.py` | `VisionCheckin` |
| `vision_comments` | `vision_plus.py` | `VisionComment` |
| `vision_objectifs` | `server.py` | `VisionObjectif` |
| `vision_pouls_business` | `server.py` | `VisionPoulsBusiness` |
| `vision_profiles` | `server.py` | `VisionProfile` |
| `vision_roadmap_items` | `server.py` | `RoadmapItem` |
| `vision_shares` | `vision_plus.py` | `VisionShare` |
| `vision_taches` | `server.py` | `VisionTache` |
| `vision_victoires` | `server.py` | `VisionVictoire` |
| `vision_weekly_mails` | `vision_plus.py` | `VisionWeeklyMail` |

### `radar` — Radar VisionAct : signaux du marché local, prospects (Apollo)

| Table | Déclarée dans | Modèle |
|---|---|---|
| `radar_prospects` | `apollo_ext.py` | `RadarProspect` |
| `radar_signaux` | `radar_signaux.py` | `RadarSignal` |

## 05 — Services partagés : identité, SSO, rôles, notifications — 8 tables

### `identite_acces` — Connexion, SSO, suspension de comptes, espace Perso/Pro (résolution du tenant), compte démo

| Table | Déclarée dans | Modèle |
|---|---|---|
| `login_tokens` | `server.py` | `LoginToken` |
| `membres_entreprise` | `espace_pro_ext.py` | `MembreEntreprise` |
| `sso_codes` | `sso_ext.py` | `SsoCode` |
| `users` | `server.py` | `User` |

### `notifications` — Cloche, Web Push, canaux WhatsApp/Telegram, relances, actualité du matin, relance onboarding

| Table | Déclarée dans | Modèle |
|---|---|---|
| `actu_envois` | `actualite_ext.py` | `ActuEnvoi` |
| `notifications_inbox` | `notifications_ext.py` | `NotifInbox` |
| `push_subscriptions` | `push_ext.py` | `PushSubscription` |
| `relances_envoyees` | `relances_ext.py` | `Relance` |

## 06 — Services externes : connecteurs vers les fournisseurs — 1 tables

### `integrations` — Connexions externes : jeton Shopify, coffre des connexions, Trello, Teams, CRM

| Table | Déclarée dans | Modèle |
|---|---|---|
| `user_connections` | `server.py` | `UserConnection` |

## Table `documents` (stockage des routeurs `/api/copilote` — VisionAct)

Une seule table SQL (`lib/db.py`) où chaque ligne porte une `collection`. Propriétaire : **VisionAct**
(routeurs `routers/`), sauf les collections des tunnels et des paiements de tunnels, qui appartiennent au même
VisionAct (tunnels créés par les utilisateurs).

| Collection | Utilisée par | Homonyme d'une table SQL |
|---|---|---|
| `copilote_espace` | admin_tunnels, cercle, copilote, tunnels_publics |  |
| `mollie_connect` | paiements_tunnels |  |
| `partenaires_financement` | partenaires_financement |  |
| `pilotage_imports` | cercle, pilotage |  |
| `pilotage_objectif` | cercle, radar |  |
| `plan_actions` | cercle, copilote, plan, radar, tunnels_publics, vision |  |
| `plan_objectifs` | cercle, plan |  |
| `plan_processus` | plan |  |
| `radar_collecte` | copilote |  |
| `radar_opposition` | copilote, radar |  |
| `radar_prospects` | cercle, radar | **oui** — deux sources de vérité possibles |
| `radar_reglages` | cercle, copilote, radar |  |
| `radar_signaux` | cercle, copilote, radar, tunnels_publics | **oui** — deux sources de vérité possibles |
| `radar_sources` | radar |  |
| `reglages_zayado` | tunnels_publics |  |
| `tunnel_editeur` | tunnels_publics |  |
| `tunnel_images` | tunnels_publics |  |
| `tunnel_modeles` | admin_tunnels, tunnels_modeles |  |
| `tunnel_paiement_reglages` | paiements_tunnels |  |
| `tunnel_paiements` | paiements_tunnels |  |
| `tunnels_publics` | copilote, tunnels_publics |  |
| `victoires` | vision |  |
| `vision_board_images` | vision |  |
| `vision_checkins` | plan, vision | **oui** — deux sources de vérité possibles |
| `vision_finances` | pilotage, vision |  |
| `vision_profil` | copilote, pilotage, vision |  |
| `vision_rituels` | plan, vision |  |
| `vision_roue` | vision |  |
