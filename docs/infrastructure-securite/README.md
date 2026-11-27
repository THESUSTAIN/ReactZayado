# Infrastructure & sécurité — déploiement, bascule, retour arrière

## Conteneurs et images

Toutes les images se construisent depuis la **racine du dépôt** (`docker build -f <Dockerfile> .`).

| Image | Dockerfile | Rôle |
|---|---|---|
| `zayado-api` | `backend/zayado-backend/Dockerfile` | API (`RUN_CRONS=0`) **et** worker (`RUN_CRONS=1`) : même image, rôle par variables |
| `zayado-frontend` | `frontend/zayado-frontend/Dockerfile` | nginx + SPA, proxy `/api` → API privée |
| `zayado-whatsapp` | `services_externes/whatsapp/service/Dockerfile` | whatsapp-web.js + Chromium, volume `/data` |
| `zayado-sauvegardes` | `bases_de_donnees/sauvegardes/Dockerfile` | mariadb-dump → disque et/ou S3, test de restauration |

Aucun secret dans les images ni dans Git : tout passe par les variables du service (modèle :
`infrastructure_securite/docker/.env.example` et `.env.production.example`, variables réellement lues par le code). La CI le
vérifie (`ci/verifier_images.sh`, gitleaks).

## Deux environnements

| | Développement local | Production (VPS Hostinger) |
|---|---|---|
| Fichier | `docker/compose.dev.yml` (+ `compose.dump-local.yml`) | `docker/compose.prod.yml` |
| Lancement | `docker/demarrer-local.ps1` | `deploiement/deployer.sh` (pré-contrôles obligatoires) |
| Variables | `docker/.env.example` | `docker/.env.production.example` |
| Base | MariaDB 11.8 locale (copie de l'export Hostinger) | MariaDB Hostinger **existante** |
| Envois (e-mails, Telegram, push) | bac à sable : capturés dans Mailpit / simulés | réels |
| Fichiers téléversés | disque local (volume) | stockage Emergent (inchangé) |
| Code | monté, rechargement automatique | images construites sur le serveur |
| Sauvegardes | — | quotidiennes + test de restauration hebdomadaire |
| Documentation | `LOCAL-DOCKER-DESKTOP.md` | `DEPLOIEMENT-HOSTINGER.md`, `MIGRATION-RAILWAY-HOSTINGER.md`, `DIAGNOSTIC-FERNET.md` |

## Railway (production actuelle, à retirer)

- La production tourne encore sur Railway, avec l'ancienne arborescence (`backend/` à la racine) : le code
  restructuré ne s'y déploie pas tel quel. Aucun déploiement Railway n'est prévu.
- `.railway/railway.ts` (non appliqué) et `DEPLOIEMENT-RAILWAY.md` restent jusqu'à la phase 7 du plan de migration,
  puis seront archivés dans `archives/deploiement-ancien/`.
- Les fichiers `railway.json` ne sont plus lus à partir du 2026-12-01 : les services actuels gardent les
  réglages de leur tableau de bord jusqu'à la bascule.

## Retour arrière

Tant que Railway n'est pas supprimé : remettre l'enregistrement DNS de `app.zayado.net` vers Railway et y
réactiver les tâches de fond. La base étant la même des deux côtés et aucune migration destructive n'étant
prévue, aucune donnée n'est à rapatrier.
