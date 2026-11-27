# Audit de l'arborescence physique — 7 dossiers principaux

- **Date** : 2026-11-18. **Aucun fichier n'a été déplacé** pendant cet audit.
- **Cible** : `frontend/`, `backend/`, `visionact/`, `bases_de_donnees/`, `services_partages/`,
  `services_externes/`, `infrastructure_securite/` à la racine. `docs/` reste réservé à la documentation.
- **Mesuré sur le code** : imports Python réels, tests qui citent le module, lectures de l'espace
  global `g`, symboles publiés et relus ailleurs.

## 1. Contraintes qui décident de ce qui peut bouger

| Contrainte | Constat vérifié | Conséquence |
|---|---|---|
| **Railway, service backend** | Root Directory = `backend` (déduit : `railway.json` et `Dockerfile` y sont, chemins relatifs ; à confirmer dans Railway). `Dockerfile` : `COPY . .`, `uvicorn server:app` | Un fichier Python placé hors de `backend/` **n'est pas dans l'image** : il ne peut pas tourner en production |
| **Railway, service frontend** | Root Directory = `frontend` (déduit de la même façon). Le Dockerfile copie `nginx.conf` et `docker-entrypoint.d/` depuis ce dossier | Les écrans VisionAct ne peuvent pas sortir de `frontend/` sans une application VisionAct séparée, ou un contexte de build élargi |
| **Railway, service WhatsApp** | Root Directory = `/WhatsApp-service` (son README) | Le déplacer impose de changer ce réglage le même jour |
| **Emergent** | Supervisor : `/app/backend` (uvicorn) et `/app/frontend` (`yarn dev`). Base locale par défaut `/app/backend/kairos.db`. Dossiers `.emergent/`, `memory/`, `test_reports/` | `backend/` et `frontend/` restent à leur place (c'est déjà leur nom cible) |
| **Imports Python** | Les modules s'importent par leur nom à la racine de `backend/` (`commerce_ext`, `lib.db`, `socle.db`). 52 imports, 118 références textuelles dans les tests | Chaque déplacement s'accompagne d'un point d'entrée de compatibilité temporaire (alias), retiré une fois les imports mis à jour |
| **Shopify** | `shopify/outils/*.py` se repèrent par chemins relatifs (`RACINE`, `THEME`, `parents[2] / vitrine-entreprise`) | Déplacement possible en mettant à jour 2 constantes |
| **Données réelles** | MySQL en production (`DATABASE_URL` Railway), `kairos.db` en local | Aucune donnée n'est déplacée ; seuls les outils et les migrations iront dans `bases_de_donnees/` |

### Le verrou principal : le lot A

Pour que `visionact/`, `services_partages/`, `services_externes/` et `bases_de_donnees/` contiennent
du **code qui tourne**, le service backend doit être construit depuis la **racine du dépôt** et non plus
depuis `backend/`. Concrètement, dans Railway (service backend) :
- Root Directory : `/` ;
- chemin du Dockerfile : `backend/Dockerfile`, réécrit pour copier `backend/` et les dossiers partagés ;
- chemin de configuration : `backend/railway.json`.

Il faut aussi un point d'entrée de compatibilité : `server.py` ajoute la racine du dépôt au chemin
Python. C'est ce qui permet à Emergent (`/app`) et aux tests de continuer à fonctionner.

Retour arrière : remettre `backend` comme Root Directory. Tant que le lot A n'est pas fait, seuls les
lots 0, 1 et F sont possibles sans risque pour la production.

## 2. Backend (`backend/`) — fichier par fichier

| Emplacement actuel | Emplacement cible | Justification | Dépendances | Risque | Action recommandée |
|---|---|---|---|---|---|
| `server.py` | `backend/server.py` | Racine de composition ; contient encore auth, User, Vision, leads, e-mail | importé par 2, cité par 26 test(s) | — | Rester. Se vide lot après lot : auth et `User` → services_partages, Vision → visionact, Brevo → services_externes |
| `modules_registre.py` | `backend/modules_registre.py` | Ordre d'installation et carte des contextes | importé par 1, cité par 1 test(s) | — | Rester |
| `conftest.py` | `backend/conftest.py` | Alias pytest exigé par la suite | cité par 10 test(s) | — | Rester |
| `commerce_ext.py` | `backend/offres_facturation/commerce.py` | Domaine Zayado : abonnements, commandes, Mollie | cité par 2 test(s), lit 14 symbole(s) de `g`, 28 lecture(s) de ses symboles ailleurs | Moyen | Lot 1. L'adaptateur Mollie part plus tard dans services_externes/paiement (lot C) |
| `prix_ext.py` | `backend/offres_facturation/prix.py` | Domaine Zayado | cité par 1 test(s), lit 10 symbole(s) de `g` | Moyen | Lot 1 |
| `part2_ext.py` | `backend/marketplace/vendeurs.py` | Domaine Zayado (vendeurs, produits), mais module mixte : génération d'images incluse | cité par 1 test(s), lit 16 symbole(s) de `g`, 10 lecture(s) de ses symboles ailleurs | Élevé | Lot 1 pour la partie vendeurs ; la génération d'images part dans services_externes/ia (lot C). À scinder, pas à copier |
| `shopify_ext.py` | `backend/marketplace/commandes_shopify.py` | Domaine Zayado | cité par 2 test(s), lit 9 symbole(s) de `g`, 5 lecture(s) de ses symboles ailleurs | Moyen | Lot 1 |
| `vendeur_dokan_ext.py` | `backend/marketplace/espace_vendeur.py` | Domaine Zayado | cité par 1 test(s), lit 9 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs | Moyen | Lot 1 |
| `boutique_installation_ext.py` | `backend/marketplace/installation_boutique.py` | Domaine Zayado (utilise `assets/boutique/`) | cité par 1 test(s), lit 6 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs | Moyen | Lot 1, avec `assets/boutique/` |
| `tunnel_zayado_ext.py` | `backend/acquisition/tunnel_zayado.py` | Domaine Zayado | cité par 1 test(s), lit 6 symbole(s) de `g` | Moyen | Lot 1 |
| `newsletters_ext.py` | `backend/acquisition/newsletters.py` | Domaine Zayado | cité par 1 test(s), lit 5 symbole(s) de `g`, 2 lecture(s) de ses symboles ailleurs | Moyen | Lot 1 |
| `emails_ia_ext.py` | `backend/acquisition/emails_ia.py` | Domaine Zayado ; son test l'installe avec un `g` isolé | cité par 2 test(s), lit 16 symbole(s) de `g`, 3 lecture(s) de ses symboles ailleurs | Élevé | Réécrire le test d'abord (lot 4b de l'ADR), puis lot 1 |
| `journal_ext.py` | `backend/acquisition/journal.py` | Domaine Zayado | cité par 1 test(s), lit 17 symbole(s) de `g` | Moyen | Lot 1 |
| `carrousel_ext.py` | `backend/acquisition/carrousel.py` | Domaine Zayado | cité par 1 test(s), lit 2 symbole(s) de `g` | Faible | Lot 1 |
| `marque_ext.py` | `backend/acquisition/marque.py` | Domaine Zayado | cité par 1 test(s), lit 5 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs | Faible | Lot 1 |
| `reprise_conseil_ext.py` | `backend/reprise_cession/reprise_conseil.py` | Domaine Zayado. Contient aussi le choix du modèle IA (20 lectures ailleurs) | cité par 1 test(s), lit 11 symbole(s) de `g`, 20 lecture(s) de ses symboles ailleurs | Élevé | Lot C d'abord : sortir `_client_llm` vers services_externes/ia ; puis lot 1 |
| `cession_ext.py` | `backend/reprise_cession/cession.py` | Domaine Zayado | cité par 2 test(s), lit 4 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs | Moyen | Lot 1 |
| `routers/partenaires_financement.py` | `backend/reprise_cession/partenaires_financement.py` | Domaine Zayado (annuaire reprise sans apport) | aucune | Faible | Lot 1 |
| `admin_plus_ext.py` | `backend/administration/console.py` | Domaine Zayado | cité par 1 test(s), lit 25 symbole(s) de `g`, 3 lecture(s) de ses symboles ailleurs | Moyen | Lot 1 |
| `app_logs_ext.py` | `backend/administration/journaux.py` | Domaine Zayado (journaux consultés en admin) | cité par 1 test(s), lit 4 symbole(s) de `g` | Faible | Lot 1 |
| `diagnostics_ext.py` | `backend/administration/diagnostics.py` | Domaine Zayado | cité par 1 test(s), lit 7 symbole(s) de `g` | Faible | Lot 1 |
| `compte_demo_ext.py` | `backend/administration/compte_demo.py` | Domaine Zayado (outil admin de récupération) | cité par 1 test(s), lit 4 symbole(s) de `g` | Faible | Lot 1 (reclassé : c'est de l'administration, pas de l'identité) |
| `socle/` | `services_partages/socle/` | Socle technique mutualisé, déjà sans dépendance métier | **exige le lot A** | Moyen | Lot B, en premier (54 imports, déjà testé) |
| `sso_ext.py` | `services_partages/identite/sso.py` | SSO « Se connecter avec Zayado » | cité par 1 test(s), lit 5 symbole(s) de `g` · **exige le lot A** | Moyen | Lot B |
| `comptes_admin_ext.py` | `services_partages/identite/comptes.py` | Suspension et suppression de comptes | cité par 1 test(s), lit 4 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Faible | Lot B |
| `espace_pro_ext.py` | `services_partages/identite/espaces.py` | Résolution du tenant (Perso / Pro) appelée par le middleware | cité par 1 test(s), lit 9 symbole(s) de `g`, 2 lecture(s) de ses symboles ailleurs · **exige le lot A** | Élevé | Lot B, après le contrat des droits (lot 6 de l'ADR) qui retire sa surcharge de `_acces_actif` |
| `notifications_ext.py` | `services_partages/notifications/boite.py` | Cloche + `notifier` (14 lectures ailleurs) | cité par 1 test(s), lit 12 symbole(s) de `g`, 14 lecture(s) de ses symboles ailleurs · **exige le lot A** | Élevé | Lot B ; `notifier` devient un import explicite |
| `push_ext.py` | `services_partages/notifications/push.py` | Transport Web Push | cité par 1 test(s), lit 1 symbole(s) de `g`, 9 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot B |
| `canaux_ext.py` | `services_partages/notifications/canaux.py` | Canaux WhatsApp/Telegram par utilisateur | importé par 3, cité par 1 test(s), lit 10 symbole(s) de `g` · **exige le lot A** | Moyen | Lot B (appelle WhatsApp-service via HTTP) |
| `llm_mammouth.py` | `services_externes/ia/llm.py` | Adaptateur IA texte (18 imports) | importé par 18, cité par 1 test(s) · **exige le lot A** | Élevé | Lot C, avec le choix du modèle selon l'offre sorti de reprise_conseil |
| `heygen_routes.py` | `services_externes/ia/heygen.py` | Adaptateur vidéo IA | importé par 1 · **exige le lot A** | Faible | Lot C |
| `shopify_auth.py` | `services_externes/shopify/auth.py` | Jeton Shopify Admin API | cité par 1 test(s), lit 2 symbole(s) de `g`, 5 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot C |
| `trello_ext.py` | `services_externes/trello.py` | Connecteur Trello | cité par 1 test(s), lit 7 symbole(s) de `g`, 5 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot C |
| `teams_ext.py` | `services_externes/microsoft_teams.py` | Pack Teams (utilise `assets/teams/`) | cité par 2 test(s), lit 1 symbole(s) de `g` · **exige le lot A** | Faible | Lot C, avec `assets/teams/` |
| `connexions_vault_ext.py` | `services_externes/connexions.py` | Coffre des connexions OAuth | cité par 1 test(s), lit 9 symbole(s) de `g` · **exige le lot A** | Moyen | Lot C |
| `crm_ext.py` | `services_externes/crm.py` | Brevo, HubSpot, Sheets, Make | cité par 1 test(s), lit 6 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot C |
| `fournisseurs_sheet.py` | `services_externes/google_microsoft/classeurs.py` | Google Sheets, Excel OneDrive, MS Lists | importé par 2 · **exige le lot A** | Faible | Lot C |
| `vision_plus.py` | `visionact/backend/pilotage/vision_plus.py` | VisionAct | cité par 1 test(s), lit 21 symbole(s) de `g`, 2 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `gamification_ext.py` | `visionact/backend/pilotage/gamification.py` | VisionAct | cité par 1 test(s), lit 5 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `victoires_ext.py` | `visionact/backend/pilotage/victoires.py` | VisionAct | cité par 2 test(s), lit 3 symbole(s) de `g`, 2 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `revue_auto_ext.py` | `visionact/backend/pilotage/revue_auto.py` | VisionAct | cité par 1 test(s), lit 5 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `processus_ext.py` | `visionact/backend/pilotage/processus.py` | VisionAct | cité par 1 test(s), lit 1 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Faible | Lot D |
| `pilotage_ext.py` | `visionact/backend/pilotage/pilotage.py` | VisionAct | importé par 1, cité par 2 test(s), lit 15 symbole(s) de `g`, 4 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `documents_ext.py` | `visionact/backend/pilotage/documents.py` | VisionAct | cité par 1 test(s), lit 5 symbole(s) de `g`, 3 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `juridique_ext.py` | `visionact/backend/copilote/juridique.py` | VisionAct | importé par 1, cité par 1 test(s) · **exige le lot A** | Faible | Lot D |
| `apollo_ext.py` | `visionact/backend/radar/apollo.py` | VisionAct ; l'appel à l'API Apollo partira dans services_externes | cité par 1 test(s), lit 6 symbole(s) de `g`, 5 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `radar_signaux.py` | `visionact/backend/radar/radar_signaux.py` | VisionAct | cité par 1 test(s), lit 9 symbole(s) de `g`, 4 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `mindset_ext.py` | `visionact/backend/bien_etre/mindset.py` | VisionAct | cité par 1 test(s), lit 12 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `rituels_ext.py` | `visionact/backend/bien_etre/rituels.py` | VisionAct | cité par 2 test(s), lit 5 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `rappels_ext.py` | `visionact/backend/bien_etre/rappels.py` | VisionAct | cité par 1 test(s), lit 6 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `diagnostic_ext.py` | `visionact/backend/bien_etre/diagnostic.py` | VisionAct | cité par 1 test(s), lit 2 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Faible | Lot D |
| `mindset_contenus.py` | `visionact/backend/bien_etre/mindset_contenus.py` | VisionAct | importé par 1 · **exige le lot A** | Faible | Lot D |
| `foi_pratique.py` | `visionact/backend/bien_etre/foi_pratique.py` | VisionAct | importé par 1 · **exige le lot A** | Faible | Lot D |
| `foi_ext.py` | `visionact/backend/ma_foi/foi.py` | VisionAct | cité par 2 test(s), lit 5 symbole(s) de `g`, 3 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `agent_business_ext.py` | `visionact/backend/agents/agent_business.py` | VisionAct | cité par 1 test(s), lit 5 symbole(s) de `g`, 7 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `agents_perso_ext.py` | `visionact/backend/agents/agents_perso.py` | VisionAct | cité par 1 test(s), lit 15 symbole(s) de `g`, 2 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `agent_missions_ext.py` | `visionact/backend/agents/agent_missions.py` | VisionAct | cité par 2 test(s), lit 17 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `organisation_ext.py` | `visionact/backend/entreprise/organisation.py` | VisionAct | importé par 1, cité par 1 test(s), lit 3 symbole(s) de `g`, 12 lecture(s) de ses symboles ailleurs · **exige le lot A** | Élevé | Lot D |
| `entreprise_ext.py` | `visionact/backend/entreprise/entreprise.py` | VisionAct | cité par 2 test(s), lit 11 symbole(s) de `g`, 2 lecture(s) de ses symboles ailleurs · **exige le lot A** | Élevé | Lot D |
| `entreprise_assistant_ext.py` | `visionact/backend/entreprise/entreprise_assistant.py` | VisionAct | cité par 2 test(s), lit 16 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `entreprise_installation_ext.py` | `visionact/backend/entreprise/entreprise_installation.py` | VisionAct | cité par 2 test(s), lit 7 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `entreprise_source_ext.py` | `visionact/backend/entreprise/entreprise_source.py` | VisionAct | cité par 2 test(s), lit 7 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `entreprise_sheet_ext.py` | `visionact/backend/entreprise/entreprise_sheet.py` | VisionAct | cité par 1 test(s), lit 9 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `equipe_collab_ext.py` | `visionact/backend/entreprise/equipe_collab.py` | VisionAct | cité par 2 test(s), lit 12 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `demandes_collaborateur_ext.py` | `visionact/backend/entreprise/demandes_collaborateur.py` | VisionAct | cité par 1 test(s), lit 7 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `entreprise_decompte.py` | `visionact/backend/entreprise/entreprise_decompte.py` | VisionAct | importé par 1, cité par 1 test(s) · **exige le lot A** | Faible | Lot D |
| `entreprise_excel.py` | `visionact/backend/entreprise/entreprise_excel.py` | VisionAct | importé par 1, cité par 1 test(s) · **exige le lot A** | Faible | Lot D |
| `relances_ext.py` | `visionact/backend/engagement/relances.py` | VisionAct — **reclassé** : logique produit qui décide quoi envoyer ; le service de notifications reste partagé | cité par 3 test(s), lit 16 symbole(s) de `g`, 1 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `actualite_ext.py` | `visionact/backend/engagement/actualite.py` | VisionAct — **reclassé** : logique produit qui décide quoi envoyer ; le service de notifications reste partagé | cité par 3 test(s), lit 15 symbole(s) de `g`, 5 lecture(s) de ses symboles ailleurs · **exige le lot A** | Moyen | Lot D |
| `onboarding_ext.py` | `visionact/backend/engagement/onboarding.py` | VisionAct — **reclassé** : logique produit qui décide quoi envoyer ; le service de notifications reste partagé | cité par 1 test(s), lit 6 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D |
| `uploads_ext.py` | `visionact/backend/pilotage/uploads.py + services_partages/stockage/` | VisionAct (photos du mur d'Élan) ; l'accès au stockage objet est mutualisable | cité par 1 test(s), lit 1 symbole(s) de `g` · **exige le lot A** | Moyen | Lot D, en scindant l'adaptateur de stockage |
| `routers/ (vision, plan, radar, pilotage, cercle, copilote, tunnels_publics, paiements_tunnels, tunnels_douleurs, admin_tunnels)` | `visionact/backend/api/` | VisionAct : routeurs `/api/copilote` et tunnels des utilisateurs | **exige le lot A** | Moyen | Lot D. L'ordre d'inclusion des routeurs est conservé |
| `models/` | `visionact/backend/api/schemas/` | VisionAct : schémas Pydantic des routeurs | **exige le lot A** | Faible | Lot D, avec routers/ |
| `lib/db.py` | `visionact/backend/stockage_documents.py` | VisionAct : table `documents`. Aussi lue par crm, mindset, relances, revue_auto, server | importé par 18, cité par 16 test(s) · **exige le lot A** | Élevé | Lot D |
| `lib/utilisateur.py, lib/notifs.py, lib/tunnels_modeles.py, lib/fec.py` | `visionact/backend/` | VisionAct | **exige le lot A** | Moyen | Lot D |
| `lib/dates.py` | `services_partages/socle/temps.py` | **Doublon partiel** : `today_iso` existe dans les deux, avec un comportement différent (fuseau `APP_TZ` ici, date locale dans le socle) | importé par 1 · **exige le lot A** | Moyen | Fusionner en une seule fonction avec fuseau, au lot B. Un seul utilisateur : entreprise_sheet_ext |
| `lib/kairosApi.js` | `archives/backend-orphelins/` | Copie JavaScript orpheline dans le backend, différente de `frontend/src/zy/lib/kairosApi.js`, importée nulle part | — | Faible | Lot 0 : archiver |
| `_dump_schema.py` | `bases_de_donnees/outils/dump_schema.py` | Génère le schéma SQL à partir des modèles | aucune | Faible | Lot 0 (script, absent de l'image Docker) |
| `seed_comptes_demo.py` | `bases_de_donnees/seeds/comptes_demo.py` | Création des comptes de test (script indépendant du démarrage) | aucune | Faible | Lot 0 |
| `Réparation de schéma dans server.py (`_reparer_schema_sync`, `_migrer_colonnes`)` | `bases_de_donnees/migrations/` | Migrations exécutées au démarrage | **exige le lot A** | Élevé | Lot E, puis passage à Alembic |
| `generer_cles_vapid.py` | `infrastructure_securite/securite/generer_cles_vapid.py` | Script ponctuel de génération de clés | aucune | Faible | Lot 0 (mettre à jour le message de push_ext qui cite la commande) |
| `Dockerfile, railway.json` | `infrastructure_securite/railway/ (après le lot A)` | Railway exige aujourd'hui ces fichiers à la racine du service | **exige le lot A** | Élevé | Rester jusqu'au lot A ; ensuite chemins personnalisés dans Railway |
| `requirements.txt` | `backend/requirements.txt` | Dépendances de l'image | — | — | Rester |
| `tests/` | `backend/tests/ (chaque test suit son module)` | Suite autonome et garde-fous | — | Moyen | Chaque lot déplace les tests du module avec lui |
| `assets/boutique/, assets/rh/, assets/teams/` | `suivent leur module (marketplace, entreprise, teams)` | Modèles lus à l'exécution | — | Moyen | Avec leur module |
| `kairos.db (non suivie)` | `backend/ (inchangé)` | **Données réelles** : la connexion par défaut pointe ici | — | Élevé | Ne pas déplacer (consigne : aucune donnée réelle déplacée sans plan validé) |

## 3. Reste du dépôt

| Emplacement actuel | Emplacement cible | Justification | Dépendances | Risque | Action recommandée |
|---|---|---|---|---|---|
| `frontend/ (application Vite)` | `frontend/` | Déjà au bon nom. Railway (Root Directory) et Emergent (supervisor, /app/frontend) l'exigent ici | — | — | Rester |
| `frontend/src/pages/copilote, src/components/vision, pages VisionAct de src/zy` | `visionact/frontend/` | Écrans VisionAct, aujourd'hui dans la même application Vite que les espaces Zayado | **exige le lot V** | Élevé | Lot V : seulement quand VisionAct aura sa propre application Vite (décision à prendre). Le contexte de build Railway du frontend ne voit que frontend/ |
| `frontend/public/App.tsx` | `archives/frontend-doublons/` | **Doublon publié** : ancienne copie de `src/App.tsx`, servie publiquement (app.zayado.net/App.tsx) | — | Faible | Lot 0 : archiver |
| `frontend/Dockerfile, nginx.conf, docker-entrypoint.d/, railway.json` | `frontend/ (puis infrastructure_securite/ si le contexte de build du frontend est élargi)` | Copiés par le Dockerfile depuis le contexte frontend/ | **exige le lot V** | Élevé | Rester |
| `shopify/theme-v2, theme, produits, journal, aimants, apercu` | `frontend/boutique_shopify/` | Site public et e-commerce zayado.net : c'est du frontend | — | Moyen | Lot F : déplacer, exclure du build Docker (.dockerignore) et du lint ; mettre à jour les constantes de chemin de `shopify/outils` et les commandes Shopify CLI de la documentation |
| `shopify/outils/*.py` | `services_externes/shopify/outils/` | Scripts qui poussent vers l'API Admin Shopify | — | Moyen | Lot F : constantes `RACINE` et `THEME` à mettre à jour (2 scripts), puis vérification à sec |
| `shopify/README.md` | `docs/frontend/BOUTIQUE-SHOPIFY.md` | Documentation | — | Faible | Lot F |
| `vitrine-entreprise/` | `archives/vitrine-entreprise/` | Ancienne vitrine CRA, non déployée ; seul `src/data/images.js` est lu par `generer_produits.py` | — | Faible | Lot F : archiver et mettre à jour un chemin. Pas de copie dans frontend/ |
| `WhatsApp-service/` | `services_externes/whatsapp/` | Microservice d'adaptation WhatsApp | **exige un réglage Railway** | Élevé | Lot W : déplacement + changement du Root Directory du service Railway le même jour (volume /data inchangé) |
| `outils_dev/routes_snapshot.py, couplage.py, snap_diag.py` | `infrastructure_securite/outils/` | Outils de contrôle des déploiements et du couplage | — | Faible | Lot 0 (corriger le chemin `/app/backend` codé en dur dans couplage.py) |
| `outils_dev/cartographie.py` | `bases_de_donnees/outils/cartographie.py` | Génère l'inventaire des tables | — | Faible | Lot 0 (corriger aussi son chemin de sortie, cassé par le renommage de docs/) |
| `tests/ (Playwright e2e)` | `infrastructure_securite/tests_e2e/` | Tests navigateur | — | Moyen | Lot I, après avoir vérifié que l'agent de test Emergent ne l'attend pas à la racine |
| `(absent) CI` | `.github/workflows/ + infrastructure_securite/ci/` | GitHub exige `.github/` à la racine ; les scripts de vérification vivent dans infrastructure_securite | — | Faible | Lot I : créer (tests, typecheck, build, garde-fous) |
| `(absent) sauvegardes, monitoring` | `infrastructure_securite/sauvegardes/, infrastructure_securite/monitoring/` | Aucun dispositif aujourd'hui | — | Faible | Lot I : créer, après décision sur l'outil (Railway, mysqldump vers S3…) |
| `archives/` | `archives/` | Fichiers retirés car prouvés inutiles, gardés pour retour arrière. Hors des 7 blocs par nature | — | — | Rester (décision possible : le garder à la racine) |
| `.emergent/, memory/, test_reports/, design_guidelines.json, plan/` | `racine (inchangé)` | Outillage de l'environnement Emergent | — | Élevé | Rester |
| `docs/` | `docs/` | Documentation uniquement. **Liens cassés** depuis le renommage de `docs/<bloc>/` : README racine, ADR, ARCHITECTURE, AUDIT, docs/visionact, memory/SPEC.md, `cartographie.py`, registre, test d'architecture (texte) | — | Faible | Lot 0 : corriger les liens |
| `.gitignore, README.md` | `racine` |  | — | — | Rester |

## 4. Ordre des lots proposé

| Lot | Contenu | Réglage externe | Risque |
|---|---|---|---|
| **0** | Corriger les liens cassés de `docs/`. Archiver les 2 doublons (`frontend/public/App.tsx`, `backend/lib/kairosApi.js`). Créer `bases_de_donnees/` (outils, seeds) et `infrastructure_securite/` (outils, sécurité) avec les **scripts qui ne sont pas dans les images** | Aucun | Faible |
| **1** | Packages Zayado **dans** `backend/` : `offres_facturation/`, `marketplace/`, `acquisition/`, `reprise_cession/`, `administration/`. Alias de compatibilité pour les anciens noms, tests déplacés avec leur module | Aucun | Moyen |
| **A** | Contexte de build du backend = racine du dépôt (voir §1) | **Railway, service backend** | Élevé (réversible) |
| **B** | `services_partages/` : socle, identité, notifications, puis stockage | Exige A | Moyen |
| **C** | `services_externes/` : IA (avec le choix du modèle sorti de `reprise_conseil`), Shopify, connecteurs, puis extraction de Mollie et Brevo | Exige A | Moyen à élevé |
| **D** | `visionact/backend/` contexte par contexte : entreprise, bien-être, Ma Foi, agents, radar, engagement, pilotage, routeurs `/api/copilote` | Exige A | Élevé |
| **E** | `bases_de_donnees/migrations/` : réparations de schéma, puis Alembic | Exige A | Élevé |
| **F** | Thème Shopify → `frontend/boutique_shopify/`, outils → `services_externes/shopify/outils/`, `vitrine-entreprise` → `archives/` | Aucun (vérifier ensuite les commandes Shopify CLI) | Moyen |
| **W** | `WhatsApp-service/` → `services_externes/whatsapp/` | **Railway, service WhatsApp** | Élevé (réversible) |
| **I** | `infrastructure_securite/` : CI, sauvegardes, monitoring ; Dockerfiles après A | Selon l'outil choisi | Faible |
| **V** | `visionact/frontend/` : application Vite propre à VisionAct | Nouveau service Railway | Élevé — décision à prendre |

Chaque lot : photo des routes et des tables avant/après (identiques), suite complète, garde-fous
d'architecture, fins de ligne CRLF conservées. **Aucun commit ni déploiement sans autorisation.**
