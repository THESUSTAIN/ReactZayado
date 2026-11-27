# 03 — VisionAct

VisionAct, c'est **app.zayado.net** : l'application des entrepreneurs (titre « VisionAct par Zayado »).
Décision du 2026-11-17 : on la **sépare d'abord dans le code**. Déploiement et base restent communs tant
que la frontière avec Zayado n'est pas propre. Aucune donnée de production n'est déplacée à cette étape.

## Périmètre

| Contexte (backend) | Modules | Écrans |
|---|---|---|
| `pilotage_perso` | `server.py` (Vision, Copilote, tâches, idées…), `vision_plus.py`, `gamification_ext.py`, `victoires_ext.py`, `revue_auto_ext.py`, `processus_ext.py`, `pilotage_ext.py`, `documents_ext.py`, `uploads_ext.py` + `routers/` (`/api/copilote/*`) | Accueil, Plan d'action, Pilotage, Vision Board, Idées, Revue |
| `radar` | `apollo_ext.py`, `radar_signaux.py` (+ `routers/radar.py`) | Radar |
| `bien_etre` | `mindset_ext.py`, `rituels_ext.py`, `rappels_ext.py`, `diagnostic_ext.py` | Bien-être, diagnostic d'équilibre |
| `ma_foi` | `foi_ext.py` | Ma Foi |
| `agents_ia` | `agent_business_ext.py`, `agents_perso_ext.py`, `agent_missions_ext.py` | Agents, chatbot B2B |
| `organisation_entreprise` | `organisation_ext.py`, `entreprise*_ext.py`, `equipe_collab_ext.py`, `demandes_collaborateur_ext.py` | Espace Entreprise ([guide](GUIDE-ESPACE-ENTREPRISE.md)) |

Tables : voir [04 — inventaire](../bases-de-donnees/INVENTAIRE-TABLES.md) (62 tables + la table `documents`).

## Ce qui empêche encore VisionAct d'être autonome

Ces liens sont mesurés et ne peuvent que diminuer : test
`test_aucune_nouvelle_dependance_entre_applications`. Situation au 2026-11-17 :

| Lien | Exemples | Lot qui le supprime |
|---|---|---|
| VisionAct → client IA rangé côté Zayado (`_client_llm` dans `reprise_conseil_ext`) | apollo, radar_signaux, mindset, victoires, revue_auto, agents, entreprise_assistant | **Lot 5** : service IA (bloc 06) |
| VisionAct et services partagés → droits d'accès (`_acces_actif`, `Abonnement`, `_titulaire_equipe`) | mindset, agents_perso, entreprise, equipe_collab, organisation, sso, canaux, espace_pro | **Lot 6** : contrat `offres_facturation` (« ce compte a-t-il accès ? »), qui deviendra une réponse du SSO quand VisionAct sera séparée |
| Zayado → VisionAct | `commerce_ext` lit `Organisation` et `EntMembre` ; `admin_plus_ext` lit `FoiPost` et `DemandeCollaborateur` | Contrats de lecture `organisation_entreprise` et `ma_foi` pour l'admin |
| Services partagés → VisionAct | `relances_ext` lit `MindsetLettre`, `EntMembre`, `proposer_revue` | **Lot 7** : les relances deviennent des abonnés à des événements |
| VisionAct → Zayado (divers) | `documents_ext` → génération d'images (`part2_ext`), `pilotage_ext` → `EmailBrouillon`, `entreprise_assistant_ext` → dossier de cession | Au cas par cas |

## Étape suivante : séparation physique

Elle ne sera lancée qu'une fois ces liens à zéro :
1. VisionAct reçoit sa propre base (les tables listées ci-dessus) ;
2. la connexion passe par le SSO Zayado (`sso_ext.py`, déjà en place pour des apps séparées) ;
3. les droits d'accès sont lus via le contrat d'abonnement ;
4. un nouveau service Railway est créé.
