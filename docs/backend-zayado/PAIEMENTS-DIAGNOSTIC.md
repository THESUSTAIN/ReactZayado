# Paiements Mollie + Stripe — diagnostic, inventaire et plan (phase 1, lecture seule)

- **Date** : 2026-11-18. **Aucun fichier de code modifié** pendant cette phase.
- **Référence de contrôle** : 653 routes et 107 tables, vérifiées par `tests/reference` (inventaire identique
  au dernier lot ; suite complète : 261 passés, 0 échec).
- **Statut** : **SUSPENDU** (règle `FERNET_KEY`, §10). Décisions de l'utilisateur intégrées (§9). Aucun développement tant que §10 n'est pas levé.
- **Mise à jour 2026-11-20** : configuration des paiements développée **en local** sur autorisation (« le développement peut commencer immédiatement en local »), voir [PAIEMENTS-CONFIGURATION.md](PAIEMENTS-CONFIGURATION.md). En production, le mode « clés en base » reste soumis au diagnostic §10.

## 1. Cause exacte de l'erreur « MOLLIE_API_KEY manque côté serveur »

**Cause immédiate** : la variable `MOLLIE_API_KEY` est absente de l'environnement du conteneur API. C'est
le cas de l'environnement local, où la procédure demandait justement de ne pas mettre de clé de production.

**Cause architecturale** : la configuration des paiements **n'existe que dans des variables
d'environnement**, sans source de vérité persistante ni gérable :

| Constat | Où | Conséquence |
|---|---|---|
| La clé est lue directement dans l'environnement, **à 4 endroits** | `commerce_ext._mollie_key`, `tunnel_zayado_ext`, `reprise_conseil_ext._mollie_cle`, `routers/paiements_tunnels._cle_zayado` | 4 lectures et **4 clients HTTP Mollie distincts** à maintenir |
| Le formulaire admin `POST /api/integrations/save` écrit dans `os.environ` du processus en cours | `server.py` | Clé **perdue au redémarrage**, **absente du worker** (autre conteneur), jamais enregistrée |
| Aucun mode test/production géré : le mode dépend du préfixe de la clé (`test_` / `live_`) | `commerce_ext` | Changer de clé change d'un coup le mode de **tous** les paiements, y compris ceux en cours |
| Le chiffrement Fernet **repasse en clair** si `FERNET_KEY` est absente | `server._chiffrer` | Inacceptable pour des clés de paiement |

## 2. État initial des intégrations

### Mollie : opérationnelle, mais dispersée

| Parcours | Module | Données | Webhook | Récurrent |
|---|---|---|---|---|
| Abonnements SaaS (achat, essai 1 €, changement d'offre, résiliation, reprise) | `commerce_ext` | `commerce_orders`, `abonnements` (`mollie_customer_id`, `mollie_subscription_id`) | `POST /api/mollie/webhook` | oui : mandat, puis abonnement Mollie (`customers/{id}/subscriptions`) |
| Produits et services à l'unité | `commerce_ext` (`/api/checkout`, `/api/commerce/checkout`) | `commerce_orders` | même webhook | — |
| Tunnel Zayado : Kit puis Fast-Track en un clic | `tunnel_zayado_ext` | `commerce_orders` (`tunnel_kit`, `tunnel_fasttrack`) | même webhook | mandat (`sequenceType first`, puis `recurring`) |
| RDV reprise à 5 € | `reprise_conseil_ext` | `commerce_orders` (`rdv_reprise`) + `reprise_rdv` | même webhook | — |
| Tunnels des utilisateurs (**Mollie Connect**, commission Zayado) | `routers/paiements_tunnels` | table `documents` (`tunnel_paiements`, `mollie_connect` : jetons OAuth chiffrés) | `POST /api/public/t-paiement/webhook` | — |
| Admin | `commerce_ext` | — | — | — |

Webhook Mollie : bonne base. Il **relit le paiement auprès de Mollie** (Mollie ne signe pas ses notifications)
et met à jour la commande retrouvée par `mollie_payment_id`, qui est unique. Une confirmation déjà reçue
n'active pas deux fois.

### Stripe : absente du code

Aucune ligne Stripe dans le backend, le frontend, les dépendances (`requirements.txt`, `package.json`) ni
la configuration. Les 20 occurrences de l'export SQL viennent toutes du **site WordPress `cms.zayado.net`**
(notifications de l'extension WooCommerce Stripe) qui partage la même base. La table `payments` (colonne
`provider`) appartient à un autre projet et est vide. **Stripe est à intégrer entièrement.**

## 3. Failles et risques relevés (à corriger dans ce chantier)

| # | Risque | Où | Gravité |
|---|---|---|---|
| R1 | **Double activation possible** : deux notifications simultanées lisent toutes deux « pas encore payé », puis prolongent l'abonnement deux fois (aucun verrou ni transition atomique) | `commerce_mollie_webhook` | Élevée |
| R2 | Montant et devise du paiement non comparés à la commande | webhook | Moyenne |
| R3 | Configuration volatile et non partagée avec le worker (§1) | `integrations/save` | Élevée |
| R4 | Secrets stockés en clair si `FERNET_KEY` manque | `server._chiffrer` | Élevée |
| R5 | **Aucun remboursement** implémenté : seul le statut `refunded` peut être posé à la main par l'admin | `commerce_ext` | Moyenne |
| R6 | Pas de réconciliation générale (seuls les RDV reprise sont relus). Un webhook perdu laisse une commande « en attente » | — | Moyenne |
| R7 | Un renouvellement d'abonnement passé de « en attente » à « payé » est traité par le parcours « nouvel achat » du webhook. Le résultat est correct, mais fragile | `_paiement_recurrent` + webhook | Faible |
| R8 | Production confirmée sur **MariaDB (Hostinger)** ; la sauvegarde supposait MySQL 8.4 | infra | **Corrigé** (mariadb-dump, 2026-11-18) |

## 4. Architecture proposée

Réutilise le code Mollie existant (regroupé, pas réécrit) et le SDK officiel `stripe` pour Stripe.

```
services_externes/paiement/          adaptateurs fournisseurs (aucune règle métier, aucune table)
  contrat.py      Prestataire (Protocol), Capacites, DemandePaiement, EtatPaiement, Identifiants
  mollie.py       MollieProvider  ← code httpx actuel de commerce_ext (+ les 3 autres clients regroupés)
  stripe.py       StripeProvider  ← SDK officiel (Checkout hébergé, Billing, Webhook.construct_event)
backend/zayado-backend/paiements_ext.py   contexte offres_facturation
  PaymentConfigurationManager   table paiements_config, chiffrement, cache 30 s (API et worker cohérents, sans redémarrage)
  PaymentProviderSelector       prestataire principal pour les NOUVEAUX paiements ; refuse un prestataire désactivé ou non configuré
  PaymentTransactionManager     transition atomique de statut (« compare-and-set ») : une confirmation = un seul effet
  WebhookManager                /api/mollie/webhook (existant, conservé) + /api/stripe/webhook (nouveau)
  Réconciliation                tâche du worker (RUN_CRONS) : commandes en attente → prestataire d'origine
```

Les modules métier (`commerce_ext`, `tunnel_zayado_ext`, `reprise_conseil_ext`) appellent le gestionnaire de
transactions au lieu d'appeler Mollie directement. Leurs routes, réponses et tables restent identiques.

**Règle d'aiguillage** : un nouveau paiement va au prestataire principal. Tout le reste (statut, webhook,
remboursement, renouvellement, résiliation) va au **prestataire et à l'environnement enregistrés sur la
transaction ou l'abonnement**. Aucune bascule automatique, jamais.

### Matrice des capacités (exposée au dashboard et vérifiée avant chaque opération)

| Capacité | Mollie | Stripe |
|---|---|---|
| Paiement unique (redirection hébergée) | oui | oui (Checkout) |
| Abonnement récurrent | oui (mandat + abonnement) | oui (Billing) |
| Essai à 1 € puis prix plein | oui | oui (essai + frais unique de 1 €) |
| Paiement en un clic après un premier achat (Fast-Track) | oui (mandat) | oui (`off_session`) |
| Remboursement total / partiel | à ajouter | oui |
| Tunnels des créateurs avec commission (Connect) | oui (Mollie Connect, conservé tel quel) | oui : Stripe Connect, voir §11 |

## 5. Modèle de données (migrations additives uniquement)

| Changement | Détail |
|---|---|
| Nouvelle table `paiements_config` | 1 ligne par prestataire et environnement : activé, clés chiffrées (Fernet), clé publiable, secret webhook chiffré, date et résultat de la dernière vérification, auteur et date de modification. 1 ligne « principal » |
| Nouvelle table `paiements_evenements` | Journal et anti-rejeu : (prestataire, identifiant d'événement) **unique**, type, référence, résultat, date |
| `commerce_orders` + 3 colonnes | `prestataire` (NULL = Mollie pour l'historique), `paiement_externe_id`, `environnement` (`test` / `live`). `mollie_payment_id` est conservé et toujours renseigné pour Mollie |
| `abonnements` + 3 colonnes | `prestataire`, `stripe_customer_id`, `stripe_subscription_id` |

Résultat attendu : **109 tables** (+2) et environ **9 routes** de plus (configuration admin, tests de
connexion, choix du principal, webhook Stripe, remboursement, réconciliation manuelle). Les 653 routes
existantes sont conservées à l'identique. Le référentiel sera mis à jour avec cette justification.
Retour arrière : les colonnes et tables ajoutées sont ignorées par l'ancien code ; redéployer le commit
précédent suffit.

## 6. Dashboard (Administration › Paramètres › Moyens de paiement)

Nouvel onglet dans `zy/pages/Admin.jsx` (même composant de menu que les autres onglets), en réutilisant les
styles d'`AdminPrix` / `AdminBranchements`. Une carte par prestataire :
- clés (champs « remplacer », jamais réaffichées) ;
- mode test ou production ;
- activation ;
- URL du webhook à copier ;
- bouton « Tester la connexion », avec l'état et la date de la dernière vérification.

En tête : le prestataire principal, avec un sélecteur **limité aux prestataires activés et vérifiés**. Chaque
changement est inscrit au journal admin existant (`admin_actions`). L'ancien formulaire
`integrations/save` ne permettra plus de saisir les clés de paiement : il renverra vers l'onglet.

## 7. Sécurité

- Les secrets sont chiffrés en base avec Fernet (AES + HMAC). **Enregistrement refusé si `FERNET_KEY` est absente.**
- Les réponses de l'API ne renvoient que « configuré / non configuré » et les 4 derniers caractères.
  Aucun secret dans les journaux : filtre explicite et test dédié.
- Routes protégées par le contrôle « admin » côté serveur (`exiger_role`). Authentification par jeton
  Bearer, donc pas de risque CSRF par cookie. Entrées validées par Pydantic : forme des clés
  `test_/live_` pour Mollie, `sk_/pk_/whsec_` pour Stripe, cohérence avec le mode choisi.
- Mode test et mode production séparés : un jeu de clés par mode. Chaque transaction garde son environnement.
- Rotation : on remplace la clé, le test de connexion se lance automatiquement, et la clé précédente reste
  utilisable pour vérifier les transactions déjà commencées pendant 30 jours.
- Webhook Stripe vérifié par signature (`Webhook.construct_event`). Webhook Mollie vérifié en relisant le
  paiement chez Mollie. Contrôle du montant, de la devise, de la référence et de l'environnement.
  Anti-rejeu par `paiements_evenements`. La redirection de retour ne vaut jamais preuve de paiement.

## 8. Tests prévus

Les deux prestataires sont simulés. Mollie passe par le faux serveur HTTP existant (`conftest.FauxHttp`),
Stripe par un faux client HTTP branché sur le SDK. **Aucun appel réel.** Ces tests couvrent :
- **la configuration** : valide, manquante, sans `FERNET_KEY` ;
- **l'administration** : permissions admin et utilisateur, secrets jamais renvoyés ni journalisés, refus de
  sélectionner un prestataire désactivé ;
- **les paiements** : réussis, refusés, annulés, expirés, en attente ; webhooks valides, invalides (mauvaise
  signature) et rejoués ; deux webhooks simultanés n'ont qu'un seul effet ; montant incohérent rejeté ;
- **les changements de prestataire** : un paiement Mollie en cours reste confirmé par Mollie après passage
  à Stripe, et inversement ;
- **les abonnements** : création, renouvellement, échec, résiliation, prestataire conservé ;
- **les remboursements** : total et partiel ; **la réconciliation** : webhook manquant, sans double effet ;
- **la non-régression** : tous les tests existants (`test_abonnement_auto`, `test_essai`, `test_admin`,
  `test_tunnel_zayado_iter3`…) **inchangés**, plus l'inventaire de référence.

Tests réels avec les fournisseurs (bacs à sable Mollie et Stripe) : seulement avec vos **clés de test**, à
votre demande. Ils seront signalés séparément dans le rapport.

## 9. Décisions validées (2026-11-18)

1. **Stripe a le même périmètre que Mollie**, y compris les tunnels et les paiements des créateurs (Stripe
   Connect, §11). Aucune fonction n'est exclue sans justification technique.
2. **Mollie reste le prestataire principal par défaut.** Le dashboard est la source prioritaire. À défaut,
   les variables Railway existantes sont reprises. Aucune configuration existante n'est écrasée automatiquement.
3. **Comptes Mollie Connect conservés intégralement.** Aucune migration automatique de compte, d'abonnement,
   de paiement ou d'historique.
4. **Remboursement total** : l'accès à l'offre concernée est révoqué automatiquement, sauf si l'admin choisit
   « conserver l'accès » au moment du remboursement. **Remboursement partiel** : aucune révocation.
   Opérations uniques, historique conservé.
5. **`FERNET_KEY` : priorité absolue** (§10).

## 10. `FERNET_KEY` — audit (lecture seule)

### 10.1 Ce que la clé chiffre réellement (analyse du code)

| Donnée | Stockage | Code |
|---|---|---|
| **Jetons OAuth Mollie Connect des créateurs** (accès + rafraîchissement) | table `documents`, collection `mollie_connect` | `routers/paiements_tunnels.py` |
| **IBAN des créateurs** (encaissement centralisé) | `documents`, réglages de paiement des tunnels | `routers/paiements_tunnels.py` |
| Jeton d'état du retour OAuth Mollie Connect (temporaire) | URL | `routers/paiements_tunnels.py` |
| Identifiants des connexions : WhatsApp, Telegram (jeton de bot), **Qonto** (clés bancaires), Trello, Google, Microsoft, Make, TheSustain, coffre des connexions | `user_connections.credentials_enc` | `server.py`, `part2_ext.py`, `trello_ext.py`, `connexions_vault_ext.py` |
| N° de sécurité sociale des salariés (optionnel) | `ent_membres.secu_chiffre` | `entreprise_ext.py` |

**`MOLLIE_API_KEY` n'est pas chiffrée par `FERNET_KEY`** : elle n'existe que comme variable d'environnement
Railway, jamais en base.

Comportements à connaître :
- **Sans `FERNET_KEY`**, les jetons Mollie Connect, les IBAN et la plupart des identifiants sont **enregistrés
  en clair**. Seuls Qonto et le N° de sécu refusent l'enregistrement.
- Quand le déchiffrement échoue (mauvaise clé), `_dechiffrer` **renvoie la valeur chiffrée sans signaler
  d'erreur**. Avec une autre clé, les intégrations échoueraient silencieusement. **Changer de clé n'est donc
  jamais anodin.**

### 10.2 Ce que l'export du 27/09/2026 permet d'établir

Analyse de la forme des valeurs uniquement (préfixe `gAAAAA` des jetons Fernet), sans lecture de contenu :
**aucune valeur chiffrée dans l'export**. 16 comptes, 2 commandes, 0 abonnement ; `user_connections` est vide ;
la table `documents` (Mollie Connect) et `ent_membres` n'existaient pas encore. **L'export ne permet ni de
confirmer ni d'infirmer** l'usage de la clé en production.

### 10.3 Ce qui ne peut pas être vérifié d'ici

Aucun accès aux secrets Railway ou Hostinger depuis cet environnement (et c'est voulu). **Restent donc non
confirmés** :
1. la présence de `FERNET_KEY` sur le service backend de production ;
2. l'existence en production de données chiffrées (jetons Mollie Connect, IBAN, Qonto…) ;
3. leur déchiffrement correct avec la clé actuelle.

### 10.4 Vérifications à faire (aucune ne révèle la valeur)

1. **Présence** : Railway › service backend › *Variables* : la variable `FERNET_KEY` existe-t-elle ? (Lire
   le nom seulement : Railway masque les valeurs.) **Équivalent dans l'application** : Admin › Branchements ›
   ligne « Chiffrement des clés (FERNET_KEY) » (vert = présente).
2. **Données chiffrées et déchiffrables** : script de diagnostic en **lecture seule**, à créer **après votre
   accord** et à lancer dans le conteneur de production (`railway ssh`). Il affiche seulement :
   - des **comptes** par champ : chiffré et déchiffrable, chiffré et **non** déchiffrable, en clair, vide ;
   - une **empreinte** de la clé (8 premiers caractères de son SHA-256) pour comparer l'ancienne et la
     nouvelle infrastructure. Cette empreinte ne permet pas de retrouver la clé.
   Il n'affiche jamais une valeur, ni une clé, ni un jeton.
3. **Sauvegarde de la clé** : copiez la valeur actuelle dans votre gestionnaire de mots de passe (hors Git,
   hors du dépôt, hors de Docker). Pour la restaurer, il suffit de saisir la même valeur dans les variables du
   nouveau service.

### 10.5 Règles appliquées dans la suite du chantier

- La clé n'est jamais régénérée, remplacée, supprimée ni affichée. Elle est conservée à l'identique sur la
  nouvelle infrastructure ; l'empreinte doit être la même avant et après la bascule.
- Le chiffrement des nouvelles clés de paiement réutilise la même clé (même Fernet). **Enregistrement refusé si
  elle est absente.**
- Le déchiffrement des secrets de paiement lève une erreur explicite en cas d'échec, sans renvoyer la valeur
  chiffrée. Le comportement de `_dechiffrer` pour les autres données ne change pas dans ce chantier.
- Une rotation future de la clé passera par `MultiFernet` (ancienne et nouvelle clé lues ensemble), avec
  re-chiffrement contrôlé. **Rien de tout cela dans ce chantier.**

## 11. Stripe Connect pour les créateurs — vérifications

| Sujet | Constat (documentation Stripe) | Conséquence |
|---|---|---|
| Modèle | Charges directes sur le compte du créateur avec `application_fee_amount` (commission de la plateforme), soit l'équivalent exact de Mollie Connect + `applicationFee` | Même logique de commission que l'existant |
| Type de compte | Stripe recommande les « controller properties » plutôt que les types historiques Standard / Express / Custom | Comptes créés avec controller properties, vérification prise en charge par Stripe |
| Vérification (KYC) | Exigences européennes renforcées en 2026 (identité, bénéficiaires effectifs et dirigeants) ; le parcours hébergé par Stripe se met à jour automatiquement | Parcours hébergé Stripe (Account Links) : aucune donnée d'identité ne passe par Zayado |
| Litiges | Sur un compte de type Standard en charges directes, c'est le compte connecté qui porte fraude et litiges | Risque porté par le créateur, comme avec Mollie Connect |
| Coût Connect | Gratuit si Stripe gère la tarification des comptes, environ 2 $ par compte actif et par mois sinon | À arbitrer à la configuration de la plateforme |
| Prérequis Zayado | Compte Stripe de **plateforme** avec Connect activé et profil de plateforme rempli | Démarche à faire par vous dans le dashboard Stripe |
| Obligations fiscales | DAC7 : obligations déclaratives des plateformes numériques en France depuis 2023 | **À valider avec votre expert-comptable** (s'applique déjà à Mollie Connect) |

## 12. Stripe Connect — compléments techniques (sans intégration)

Complète le tableau Stripe Connect ci-dessus ; pas de répétition des points déjà couverts (KYC, litiges, coût, DAC7).

| Sujet | Recommandation |
|---|---|
| Modèle de charge | **Direct charges** sur le compte du créateur + `application_fee_amount`, symétrique de Mollie Connect + `applicationFee` |
| Responsabilité des pertes | *controller properties* avec pertes portées par Stripe/le créateur : Zayado n'absorbe pas les soldes négatifs |
| Suivi de l'onboarding | webhook `account.updated` (`charges_enabled`, `requirements`) ; paiement refusé tant que le compte n'est pas actif |
| Abonnements créateurs | Billing sur le compte connecté (en-tête `Stripe-Account`) + `application_fee_percent` |
| Remboursements | sur le compte connecté ; `refund_application_fee` à trancher ; vos règles d'accès s'appliquent (total → révocation, partiel → aucune) |
| Webhooks | deux secrets distincts (compte plateforme / événements Connect), signature vérifiée, traitement idempotent par identifiant d'événement |
| Coexistence | fournisseur enregistré par paiement ; comptes Mollie Connect conservés, aucun basculement automatique |

Statut : **analyse terminée, intégration non commencée**, en attente de validation et d'un diagnostic FERNET vert.
