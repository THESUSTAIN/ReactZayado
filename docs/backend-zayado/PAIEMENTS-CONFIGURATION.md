# Configuration des paiements — Mollie / Stripe (développement local, 2026-11-20)

- **Statut** : développé et testé **en local uniquement**. Aucun commit, aucun déploiement, aucune variable
  Railway modifiée, aucun vrai paiement. La production reste sur Mollie tant que rien n'est déployé.
- **Où** : Admin (`admin.zayado.net`, application `frontend/zayado-admin`) › **Paramètres › Configuration des paiements**.
- **Référence** : 664 routes, 112 tables (`tests/reference`, inventaire mis à jour).

## 1. Ce qui change pour l'utilisateur final

Rien tant que Mollie reste actif (valeur par défaut) : mêmes corps envoyés à Mollie, même webhook
`/api/mollie/webhook`, mêmes pages de retour. Le test `test_paiement_mollie_existant_inchange` et les suites
existantes (`test_abonnement_auto`, `test_essai`, `test_tunnel_zayado_iter3`…) le vérifient.

## 2. Deux réglages indépendants

| Réglage | Où | Valeurs | Défaut |
|---|---|---|---|
| **Source des clés** | variable `USER_BD_PAIEMENT_KEYS` (serveur) | `false` : variables Railway · `true` : base de données chiffrée | `false` (absente) |
| **Fournisseur actif** | page admin (table `paiements_selection`) | `mollie` ou `stripe` | `mollie` |

La source n'est **jamais** modifiable depuis le navigateur : la page l'affiche et désactive les champs en mode Railway.

### Mode Railway (`USER_BD_PAIEMENT_KEYS=false` ou absente)

`MOLLIE_API_KEY` (+ `MOLLIE_PROFILE_ID`, `MOLLIE_TESTMODE` pour un jeton d'organisation), `STRIPE_SECRET_KEY`,
`STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`. La page montre seulement « définie / absente » pour chacune.

### Mode base de données (`USER_BD_PAIEMENT_KEYS=true`)

1. L'admin saisit les clés (champ vide = valeur inchangée) et le mode Test / Production.
2. Le serveur vérifie le format et la cohérence test / production, puis **chiffre avec `FERNET_KEY`** et enregistre
   les jetons dans `paiements_config.cles_chiffrees`. Rien n'est écrit si le chiffrement n'est pas opérationnel.
3. Au moment d'un paiement, le serveur déchiffre **en mémoire** et passe la clé au seul client HTTP du fournisseur.
4. Fournisseur **actif** : de nouvelles clés ne remplacent les anciennes que si leur test de connexion réussit.

`FERNET_KEY` n'est jamais générée, remplacée ni écrite par le code : elle est seulement lue. Absente ou invalide →
écriture et utilisation des clés en base refusées (503) ; clé différente de celle qui a chiffré → « clés illisibles ».

**Aucun repli** d'une source vers l'autre : en mode base sans clé Mollie, les paiements sont refusés et la page
l'affiche en rouge, même si `MOLLIE_API_KEY` existe sur Railway.

## 3. Changer de fournisseur

1. Renseigner les clés (Railway ou page selon le mode).
2. **Tester la connexion** : appel réel au fournisseur (Mollie : `GET /v2/methods` ; Stripe : `GET /v1/balance`
   + contrôle de la Publishable Key et du Webhook Signing Secret). Le résultat est mémorisé avec l'empreinte des clés testées.
3. **Activer** → fenêtre de confirmation → le serveur revérifie tout (configuration complète, dernier test réussi
   **avec ces clés-là**) puis change la ligne unique `paiements_selection` par mise à jour conditionnelle (version) :
   deux fournisseurs actifs sont impossibles, deux administrateurs simultanés ne s'écrasent pas.
4. « Désactiver » = activer l'autre fournisseur.

Effet immédiat sur les nouveaux paiements (sélection relue en base à chaque création de paiement).

## 4. Transactions en cours

- `commerce_orders.prestataire` (NULL = commande antérieure = Mollie) et `paiement_externe_id` (identifiant Stripe ;
  `mollie_payment_id` reste celui des commandes Mollie).
- `abonnements.prestataire`, `stripe_customer_id`, `stripe_subscription_id`.
- Un paiement en attente, un prélèvement en cours, un Fast-Track (carte enregistrée au Kit) : toujours traités par le
  fournisseur qui les a créés, même après un changement. Un abonné Mollie qui reprend une offre payée via Stripe voit
  son prélèvement Mollie arrêté avant la création du prélèvement Stripe (jamais deux prélèvements).
- **Changement de source** : les paiements existants sont relus avec les clés de la NOUVELLE source. Avant de
  basculer `USER_BD_PAIEMENT_KEYS`, enregistrer en base les clés **des mêmes comptes** : la page affiche une empreinte
  non réversible des clés de chaque source (`empreintes.railway` / `empreintes.base`) pour le vérifier.

## 5. Webhooks

| Fournisseur | Adresse | Vérification |
|---|---|---|
| Mollie | `https://app.zayado.net/api/mollie/webhook` (envoyée à Mollie à chaque paiement) | Mollie n'envoie qu'un identifiant : relu chez Mollie avec notre clé |
| Stripe | `https://app.zayado.net/api/stripe/webhook` — **à déclarer dans Stripe › Développeurs › Webhooks** | signature `Stripe-Signature` (HMAC-SHA256, ±5 min) avec le Webhook Signing Secret, puis objet relu chez Stripe |

Événements Stripe à cocher : `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
`checkout.session.async_payment_failed`, `checkout.session.expired`, `payment_intent.succeeded`,
`payment_intent.payment_failed`, `invoice.paid`, `invoice.payment_failed`.

Un identifiant envoyé au webhook d'un autre fournisseur ne correspond à aucune commande : ignoré.
Montant encaissé différent de la commande → statut `a_verifier`, accès non ouvert, alerte dans les journaux.

## 6. Périmètre

| Paiement | Suit le fournisseur actif |
|---|---|
| Abonnements SaaS, essai, changement d'offre, résiliation / reprise | oui (gestion ensuite chez le fournisseur de l'abonnement) |
| Produits et services (`/api/commerce/checkout`) | oui |
| Tunnel Zayado : Kit + Fast-Track en un clic | oui (Fast-Track chez le fournisseur du Kit) |
| Rendez-vous reprise | oui |
| Tunnels des créateurs (Mollie Connect, `routers/paiements_tunnels.py`) | **non** : compte connecté du créateur ; la clé Zayado de repli passe par le gestionnaire. Stripe Connect = étape ultérieure (§11-12 de PAIEMENTS-DIAGNOSTIC.md) |

## 7. Code

| Fichier | Rôle |
|---|---|
| `services_externes/paiement/identifiants.py` | **PaymentCredentialsManager** : seul lecteur des clés (Railway ou base), déchiffrement à la demande |
| `services_externes/paiement/chiffrement.py` | Fernet strict (aucun repli en clair, aucune génération), empreintes |
| `services_externes/paiement/gestionnaire.py` | **PaymentProviderManager** : fournisseur actif, fournisseur d'une transaction, règles d'activation |
| `services_externes/paiement/mollie.py` | **MollieProvider** : appels Mollie existants regroupés (corps identiques) |
| `services_externes/paiement/stripe.py` | **StripeProvider** : Checkout, abonnements, débit en un clic, signature des webhooks (httpx, sans SDK) |
| `backend/zayado-backend/paiements_ext.py` | tables `paiements_config` / `paiements_selection`, routes `/api/admin/paiements/*` |
| `commerce_ext.py`, `tunnel_zayado_ext.py`, `reprise_conseil_ext.py` | passent par le contrat commun ; webhook `/api/stripe/webhook` dans `commerce_ext.py` |
| `frontend/zayado-admin/src/ecrans/AdminPaiements.jsx` | la page |

Corrections de sécurité faites en passant :
- `/api/integrations/save` ne peut plus écrire `MOLLIE_API_KEY` dans l'environnement (409) ;
- le journal des actions admin (`admin_actions`) filtrait les secrets au premier niveau seulement : filtre récursif,
  et les corps de `/api/admin/paiements/*` ne sont plus journalisés du tout ;
- messages d'erreur des fournisseurs nettoyés de toute clé, même partielle (« sk_test_…abcd »).

## 8. Tests

`tests/test_paiements_config.py` (20 tests) : permissions ; Mollie par défaut ; parcours Mollie inchangé ; mode
Railway non modifiable ; test obligatoire + confirmation ; clés invalides / incomplètes / modifiées après test ;
conflit de version ; abonnement Stripe complet (signature absente / fausse / expirée, facture 0 €, renouvellement
rejoué une seule fois, résiliation) ; montant différent ; transactions gardant leur fournisseur et retour à Mollie ;
Kit + Fast-Track et rendez-vous via Stripe ; chiffrement réel en base ; Mollie et Stripe en mode base ; clés
du fournisseur actif remplacées seulement si valides ; mauvaise / absente / invalide `FERNET_KEY` ; changement de
source sans repli ; journal admin sans clé ; aucune clé dans les réponses ni les journaux.

Résultats : SQLite, suite complète verte (dont 20/20 paiements). MariaDB 10.11 (base neuve, utilisateur sans droits
d'administration) : 335 réussis ; 4 écarts sans lien (Telegram sensible à l'horodatage MariaDB, et 3 tests qui lisent
des fichiers absents de l'archive de test : frontend, `.gitignore`, service WhatsApp). Migration d'une base existante :
colonnes ajoutées, anciennes commandes intactes (`prestataire` NULL = Mollie).

## 9. Mise en production (à faire seulement sur autorisation)

1. Rien à changer pour rester sur Mollie : déployer suffit (migrations additives, Mollie par défaut, source Railway).
2. Pour Stripe en mode Railway : ajouter les 3 variables `STRIPE_*`, déclarer le webhook Stripe, tester, activer.
3. Pour le mode base : **d'abord** le diagnostic `FERNET_KEY` (PAIEMENTS-DIAGNOSTIC.md §10), puis
   `USER_BD_PAIEMENT_KEYS=true`, puis saisir les clés des mêmes comptes et comparer les empreintes.
4. Facultatif sur une base existante : index unique sur `commerce_orders.paiement_externe_id` (créé automatiquement
   sur une base neuve, la réparation de schéma n'ajoute que la colonne).

## 10. Retour arrière

- Fournisseur : réactiver Mollie depuis la page (immédiat). Les commandes Stripe en cours restent finalisables
  tant que les clés Stripe restent disponibles.
- Source : remettre `USER_BD_PAIEMENT_KEYS=false` (ou la supprimer) et redémarrer.
- Code : redéployer la version précédente ; les colonnes et tables ajoutées sont ignorées par l'ancien code
  (aucune suppression, aucune donnée perdue).
