# Déploiement sur un VPS Hostinger (Docker) — conforme à la production actuelle

Statut : **prêt dans le dépôt, rien n'est déployé.** Chaque étape marquée 🔒 attend votre autorisation.
Plan d'ensemble et retour arrière : `MIGRATION-RAILWAY-HOSTINGER.md`.

## Ce qui reste identique à aujourd'hui

| Élément | Production actuelle (Railway) | VPS Hostinger |
|---|---|---|
| Base | MariaDB Hostinger (mutualisé) | **la même base**, même `DATABASE_URL` |
| `FERNET_KEY`, `JWT_SECRET`, clés Mollie / Brevo / Shopify… | variables Railway | `.env` du serveur, **valeurs identiques** |
| Domaine | `app.zayado.net` | `app.zayado.net` (Caddy, HTTPS automatique) |
| Mollie Connect, webhooks, OAuth | URL sur `app.zayado.net` | inchangées |
| Fichiers téléversés | stockage Emergent | stockage Emergent |
| Migrations | au démarrage (`AUTO_MIGRATION`) | service `migrations` avant l'API, mêmes opérations, rien n'est supprimé |
| Tâches de fond | dans le conteneur backend | conteneur `zayado-worker`, **une seule instance** |
| Shopify | URL des webhooks déduite de `RAILWAY_PUBLIC_DOMAIN` | `SHOPIFY_WEBHOOK_BASE_URL=https://app.zayado.net` |

Ajouts : sauvegarde quotidienne de la base (`mariadb-dump`, utilisateur applicatif) sur le disque du serveur
et, si configuré, sur S3 ; test de restauration chaque dimanche sur un serveur MariaDB jetable, jamais sur la production.

## Conteneurs (`infrastructure_securite/docker/compose.prod.yml`)

| Service | Rôle |
|---|---|
| `caddy` | ports 80/443, certificats, en-têtes de sécurité |
| `zayado-frontend` | nginx + application, proxy `/api` |
| `migrations` | réparation du schéma puis arrêt (code 0) |
| `zayado-api` | requêtes, aucune tâche de fond |
| `zayado-worker` | tâches de fond — démarré à part, après l'arrêt des crons Railway |
| `whatsapp` | session WhatsApp (volume `whatsapp_session`) |
| `sauvegardes` + `restauration` | dump quotidien + test hebdomadaire de restauration |

Les images se construisent **sur le serveur** depuis le dépôt (pas de registre requis).
Option : `REGISTRE=ghcr.io/thesustain` et `VERSION=<tag>` pour tirer des images publiées par la CI.

## Étapes

1. 🔒 **VPS** : KVM 2 (2 vCPU, 8 Go) recommandé, même région que l'hébergement de la base, modèle « Ubuntu + Docker ».
   Pare-feu hPanel : 22 (restreint à votre IP), 80, 443. Créer un utilisateur non root membre du groupe `docker`.
2. 🔒 **Accès base** : hPanel → *Bases de données → MySQL distant* → ajouter **l'IP du VPS** pour la base Zayado.
3. **Dépôt** : `git clone` du dépôt sur le VPS (clé de déploiement GitHub en lecture seule).
4. **Secrets** :
   ```bash
   cp infrastructure_securite/docker/.env.production.example infrastructure_securite/docker/.env
   chmod 600 infrastructure_securite/docker/.env
   nano infrastructure_securite/docker/.env      # valeurs recopiées depuis Railway, à l'identique
   ```
   - `EMPREINTE_FERNET_ATTENDUE` : relevée sur Railway (`diagnostic_fernet.py --empreinte-seulement`, voir `DIAGNOSTIC-FERNET.md`).
   - `RESTAURATION_MOT_DE_PASSE` : `openssl rand -hex 24`.
   - Contrôle des noms (sans valeurs) : sur votre poste `railway variables --kv | cut -d= -f1 > noms.txt`,
     copier `noms.txt` sur le VPS puis `bash infrastructure_securite/deploiement/deployer.sh comparer-variables noms.txt`.
5. **Pré-contrôles** (aucun démarrage) : `bash infrastructure_securite/deploiement/deployer.sh controler`
   - `.env` en droits 600, variables obligatoires présentes, format de `DATABASE_URL`, clé Mollie ;
   - construction des images ;
   - `FERNET_KEY` comparée à l'empreinte Railway → **refus si différente** ;
   - diagnostic complet de la base **en lecture seule** → refus si une valeur chiffrée n'est pas déchiffrable.
6. 🔒 **Démarrage sans tâches de fond** : `deployer.sh demarrer`. Pour un essai avant la bascule DNS, mettre
   `DOMAINE_APP=nouveau.app.zayado.net` (enregistrement DNS A vers le VPS) en gardant
   `BACKEND_PUBLIC_URL=https://app.zayado.net`.
7. 🔒 **Bascule** : arrêter les crons Railway (`RUN_CRONS=0`, `RAPPELS_ABONNEMENT=0`, `VISION_WEEKLY_EMAIL=0`),
   pointer `app.zayado.net` vers l'IP du VPS, `DOMAINE_APP=app.zayado.net`, `deployer.sh mettre-a-jour`, puis
   `deployer.sh activer-worker --railway-arrete`.
8. **Contrôles** : `deployer.sh etat` ; `deployer.sh sauvegarder` puis vérifier le fichier dans le volume `sauvegardes`.

## Exploitation

| Besoin | Commande |
|---|---|
| Mise à jour du code | `git pull && bash infrastructure_securite/deploiement/deployer.sh mettre-a-jour` |
| Journaux | `docker compose --env-file infrastructure_securite/docker/.env -f infrastructure_securite/docker/compose.prod.yml logs -f zayado-api` |
| Sauvegardes présentes | `docker compose … exec sauvegardes python3 -m bases_de_donnees.sauvegardes.sauvegarde lister` |
| Test de restauration immédiat | `docker compose … exec sauvegardes python3 -m bases_de_donnees.sauvegardes.sauvegarde tester` |
| Copier les sauvegardes hors du VPS | renseigner `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` (+ `S3_ENDPOINT` hors AWS) |

Restaurer **en production** n'est possible qu'avec `restaurer-production <clé>` et `CONFIRMER_RESTAURATION_PRODUCTION=oui` : 🔒 à décider avec vous.

## Limites connues

- La base mutualisée limite les connexions simultanées : `DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=5` par conteneur (api + worker ≤ 20).
- Le stockage Emergent reste une dépendance externe (chantier séparé). `STOCKAGE_FICHIERS=local` existe, mais
  n'est pas à activer en production sans migration des fichiers existants.
