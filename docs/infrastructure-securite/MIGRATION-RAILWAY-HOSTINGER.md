# Plan de migration Railway → Hostinger

Statut : **phase 1 réalisée dans le dépôt (2026-11-18), non commitée ; production inchangée.** Chaque phase marquée 🔒 demande votre accord explicite.
Procédure détaillée : `DEPLOIEMENT-HOSTINGER.md`.

## 1. Cible

| Élément | Aujourd'hui | Cible |
|---|---|---|
| API + worker + frontend + WhatsApp | Railway | **VPS Hostinger (KVM 2 conseillé : 2 vCPU / 8 Go)**, Docker Compose |
| Base de données | MariaDB Hostinger (mutualisé, `u143413726_…`) | **inchangée**, même base, mêmes données |
| HTTPS / domaine | Railway | Caddy sur le VPS (certificats automatiques), DNS `app.zayado.net` → IP du VPS |
| FERNET_KEY | variable Railway | `.env` du VPS (droits 600), **valeur identique**, vérifiée par empreinte |
| Mollie Connect | comptes connectés existants | inchangés (mêmes jetons chiffrés, même URL de redirection si le domaine est conservé) |
| Sauvegardes | aucune automatisée côté app | conteneur de sauvegarde `mariadb-dump` + copie hors VPS |

Le domaine public ne change pas : webhooks Mollie, redirections OAuth (Mollie Connect, Google, etc.), liens e-mails et PWA restent valides.

## 2. Écarts corrigés dans le dépôt (phase 1 — faite)

1. `compose.prod.yml` : retirer le service `mysql:8.4` et son volume ; `DATABASE_URL` pointe vers l'hôte MariaDB Hostinger (variable, pas de valeur en dur).
2. Image sauvegardes : passer de `mysql:8.4` + `--set-gtid-purged=OFF` (incompatible MariaDB) à un client `mariadb-dump --single-transaction --routines --triggers`.
3. `shopify_ext.py` dépend de `RAILWAY_PUBLIC_DOMAIN` en repli : définir `SHOPIFY_WEBHOOK_BASE_URL=https://app.zayado.net` sur le VPS (aucun changement de code requis ; nettoyage du repli plus tard).
4. Rôles : **un seul** conteneur `worker` (`RUN_CRONS=1`, `RAPPELS_ABONNEMENT=1`, `VISION_WEEKLY_EMAIL=1`) ; l'API à `0`, pour éviter les doubles envois.
5. Supprimer `.railway/railway.ts` et la doc Railway **uniquement en phase 7** (archive dans `archives/deploiement-ancien/`).
6. CI : publication des images sur GHCR (déjà prévue) + déploiement manuel `docker compose pull && up -d` sur le VPS.

## 3. Dépendances externes à reprendre à l'identique

Inventaire des variables (`tests/reference/inventaire.py`) à recopier depuis Railway vers le `.env` du VPS, sans les afficher :
`FERNET_KEY`, `DATABASE_URL`, `JWT_SECRET`, clés Mollie (live/test, OAuth client id/secret), VAPID, SMTP/Brevo, Telegram,
clés LLM, `EMERGENT_LLM_KEY` (stockage des fichiers téléversés via `integrations.emergentagent.com` — **reste une dépendance externe**, à migrer dans un chantier séparé), Shopify, Google.
Procédure : export depuis l'interface Railway → gestionnaire de mots de passe → saisie sur le VPS. Comparaison par **noms** de variables (jamais par valeurs) avec l'inventaire.

Accès base : dans hPanel → *Bases de données → MySQL distant*, ajouter l'**IP du VPS**. Si l'accès actuel est en « N'importe quel hôte (%) » pour Railway (IP non fixes), le restreindre à l'IP du VPS **après** la bascule.

## 4. Phases

| # | Phase | Production touchée ? |
|---|---|---|
| 0 | Diagnostic FERNET sur Railway (voir `DIAGNOSTIC-FERNET.md`) + copie de secours de la clé + sauvegarde complète `mariadb-dump` de la base | Lecture seule |
| 1 🔒 | Corrections dépôt (section 2), tests, images construites en CI | Non |
| 2 🔒 | Commande du VPS, Docker, pare-feu (22 restreint, 80/443 ouverts), utilisateur non root, `.env` 600 | Non |
| 3 🔒 | Démarrage sur le VPS **sans worker** et sans webhooks, en domaine de test (`nouveau.app.zayado.net`) ; `--comparer` empreinte → IDENTIQUE ; diagnostic complet → mêmes compteurs que Railway ; recette des parcours (connexion, Mollie test, Mollie Connect lecture, uploads, WhatsApp) | Lecture base partagée seulement |
| 4 🔒 | Bascule : baisser le TTL DNS (24 h avant) ; arrêter crons Railway ; DNS → VPS ; démarrer le worker VPS ; Railway reste allumé sans crons 48 h en secours | Oui (fenêtre courte) |
| 5 | Contrôles J+1 / J+7 : webhooks Mollie reçus, paiements rapprochés, crons uniques, sauvegardes quotidiennes vérifiées par restauration test | — |
| 6 🔒 | Restreindre MySQL distant à l'IP du VPS ; session WhatsApp ré-appairée si besoin | Oui |
| 7 🔒 | Suspension puis suppression du projet Railway, retrait des fichiers Railway du dépôt | Oui |

**Retour arrière** (phases 4–6) : remettre le DNS vers Railway et réactiver ses crons. Possible tant que la base n'est pas modifiée par une migration de schéma : aucune migration de schéma n'est prévue dans ce plan.

## 5. Risques

| Risque | Parade |
|---|---|
| Clé différente sur le VPS → jetons Mollie Connect illisibles | empreinte comparée avant tout démarrage du worker ; `_dechiffrer` renvoie silencieusement le texte chiffré : ne jamais démarrer sans contrôle |
| Doubles crons pendant la bascule | worker démarré seulement après arrêt des crons Railway |
| Latence VPS ↔ MariaDB mutualisée | choisir la même région que l'hébergement mutualisé ; mesurer en phase 3 |
| Limites de connexions du mutualisé | pool SQLAlchemy réduit (ex. 5 + 5) ; option ultérieure : MariaDB sur le VPS, chantier distinct 🔒 |
| Webhooks perdus pendant la propagation DNS | Mollie relance ; rapprochement manuel J+1 |
| Session WhatsApp perdue | volume dédié ; ré-appairage prévu |
