#!/usr/bin/env bash
# Déploiement de Zayado sur un serveur Docker (VPS Hostinger) — base MariaDB Hostinger existante.
# Toujours à lancer depuis la racine du dépôt cloné sur le serveur :
#
#   bash infrastructure_securite/deploiement/deployer.sh controler        pré-contrôles seulement (aucun démarrage)
#   bash infrastructure_securite/deploiement/deployer.sh demarrer         contrôles + démarrage SANS tâches de fond
#   bash infrastructure_securite/deploiement/deployer.sh activer-worker --railway-arrete
#                                                                         démarre les tâches de fond (une seule instance)
#   bash infrastructure_securite/deploiement/deployer.sh mettre-a-jour    contrôles + reconstruction + redémarrage
#   bash infrastructure_securite/deploiement/deployer.sh etat             état et santé des conteneurs
#   bash infrastructure_securite/deploiement/deployer.sh sauvegarder      sauvegarde immédiate de la base
#   bash infrastructure_securite/deploiement/deployer.sh comparer-variables <fichier>
#                                                                         noms de variables Railway absents du .env
#
# Garanties : n'affiche aucune valeur secrète ; le contrôle FERNET_KEY et le diagnostic de la base sont en
# LECTURE SEULE ; refuse de démarrer si la clé diffère de l'empreinte relevée sur Railway ou si une valeur
# chiffrée de la base n'est pas déchiffrable avec elle.
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$RACINE"
ENV_FICHIER="infrastructure_securite/docker/.env"
COMPOSE=(docker compose --env-file "$ENV_FICHIER" -f infrastructure_securite/docker/compose.prod.yml)
DIAGNOSTIC="infrastructure_securite/securite/diagnostic_fernet.py"
SANS_WORKER=(caddy zayado-api zayado-frontend whatsapp sauvegardes)

OBLIGATOIRES=(DATABASE_URL FERNET_KEY EMPREINTE_FERNET_ATTENDUE JWT_SECRET DOMAINE_APP RESTAURATION_MOT_DE_PASSE
              PUBLIC_FRONTEND_URL BACKEND_PUBLIC_URL CORS_ORIGINS MOLLIE_API_KEY)
RECOMMANDEES=(BREVO_API_KEY BREVO_SENDER_EMAIL SHOPIFY_WEBHOOK_BASE_URL VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY
              WA_SERVICE_SECRET EMERGENT_LLM_KEY MAMMOTH_API_KEY S3_BUCKET)

ok()     { printf '  \033[32m✔\033[0m %s\n' "$*"; }
alerte() { printf '  \033[33m!\033[0m %s\n' "$*"; }
echec()  { printf '  \033[31m✘\033[0m %s\n' "$*" >&2; exit 1; }

valeur() {  # valeur d'une variable du .env, sans jamais l'afficher
  grep -E "^[[:space:]]*$1=" "$ENV_FICHIER" | tail -n 1 | cut -d= -f2- | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
    -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

controler_env() {
  echo "1. Fichier .env"
  [ -f "$ENV_FICHIER" ] || echec "$ENV_FICHIER absent : copier infrastructure_securite/docker/.env.production.example puis compléter"
  local droits; droits="$(stat -c '%a' "$ENV_FICHIER")"
  [ "$droits" = "600" ] || [ "$droits" = "400" ] || echec "droits $droits sur .env : exécuter  chmod 600 $ENV_FICHIER"
  ok "présent, droits $droits"
  local manquantes=()
  for v in "${OBLIGATOIRES[@]}"; do [ -n "$(valeur "$v")" ] || manquantes+=("$v"); done
  [ ${#manquantes[@]} -eq 0 ] || echec "variables obligatoires vides : ${manquantes[*]}"
  ok "${#OBLIGATOIRES[@]} variables obligatoires renseignées"
  for v in "${RECOMMANDEES[@]}"; do [ -n "$(valeur "$v")" ] || alerte "$v vide (fonction associée inactive)"; done
  case "$(valeur DATABASE_URL)" in mysql+aiomysql://*) ok "DATABASE_URL au format MariaDB/MySQL" ;;
    *) echec "DATABASE_URL doit commencer par mysql+aiomysql://" ;; esac
  case "$(valeur ENV)" in ""|production) ;; *) echec "ENV=$(valeur ENV) dans le .env : laisser vide ou « production »" ;; esac
  [ "$(valeur BACKEND_PUBLIC_URL)" = "https://app.zayado.net" ] \
    || alerte "BACKEND_PUBLIC_URL ≠ https://app.zayado.net : le webhook Telegram et les retours OAuth suivraient cette adresse"
  case "$(valeur MOLLIE_API_KEY)" in live_*) ok "clé Mollie de production" ;; test_*) alerte "clé Mollie de TEST" ;;
    *) echec "MOLLIE_API_KEY ni live_ ni test_" ;; esac
}

controler_images() {
  echo "2. Images Docker"
  command -v docker >/dev/null || echec "Docker absent"
  "${COMPOSE[@]}" config -q || echec "compose.prod.yml invalide avec ce .env"
  "${COMPOSE[@]}" build
  ok "images construites"
}

controler_fernet() {
  echo "3. FERNET_KEY (lecture seule)"
  "${COMPOSE[@]}" run --rm -T --no-deps zayado-api python - --comparer "$(valeur EMPREINTE_FERNET_ATTENDUE)" < "$DIAGNOSTIC" \
    || echec "FERNET_KEY différente de celle de Railway : NE PAS démarrer (recopier la clé à l'identique)"
  ok "clé identique à l'empreinte relevée sur Railway"
  echo "4. Base MariaDB Hostinger et valeurs chiffrées (lecture seule)"
  local code=0
  "${COMPOSE[@]}" run --rm -T --no-deps zayado-api python - < "$DIAGNOSTIC" || code=$?
  case $code in
    0) ok "toutes les valeurs chiffrées sont déchiffrables" ;;
    2) echec "valeurs non déchiffrables avec cette clé : démarrage refusé" ;;
    *) echec "diagnostic impossible (base injoignable ? IP du serveur autorisée dans hPanel › MySQL distant ?)" ;;
  esac
}

controler() { controler_env; controler_images; controler_fernet; echo "Pré-contrôles OK."; }

attendre_sante() {
  echo "5. Santé"
  for _ in $(seq 1 60); do
    if "${COMPOSE[@]}" ps --format '{{.Service}} {{.Health}}' | grep -E '^zayado-api healthy' >/dev/null; then
      ok "API en bonne santé"; "${COMPOSE[@]}" ps; return 0
    fi
    sleep 5
  done
  "${COMPOSE[@]}" ps -a; "${COMPOSE[@]}" logs --tail=50 migrations zayado-api
  echec "l'API ne répond pas"
}

worker_actif() { "${COMPOSE[@]}" ps --status running --services 2>/dev/null | grep -qx zayado-worker; }

case "${1:-}" in
  controler) controler ;;
  demarrer)
    controler
    "${COMPOSE[@]}" up -d "${SANS_WORKER[@]}"
    attendre_sante
    alerte "Tâches de fond NON démarrées. Après l'arrêt des crons Railway : $0 activer-worker --railway-arrete" ;;
  activer-worker)
    [ "${2:-}" = "--railway-arrete" ] || echec "confirmer que les tâches de fond Railway sont arrêtées : $0 activer-worker --railway-arrete"
    "${COMPOSE[@]}" up -d zayado-worker
    ok "tâches de fond démarrées (une instance)" ;;
  mettre-a-jour)
    controler
    if worker_actif; then "${COMPOSE[@]}" up -d "${SANS_WORKER[@]}" zayado-worker
    else "${COMPOSE[@]}" up -d "${SANS_WORKER[@]}"; fi
    attendre_sante ;;
  etat) "${COMPOSE[@]}" ps -a ;;
  sauvegarder) "${COMPOSE[@]}" exec -T sauvegardes python3 -m bases_de_donnees.sauvegardes.sauvegarde sauvegarder ;;
  comparer-variables)
    [ -f "${2:-}" ] || echec "fichier de noms attendu (un nom par ligne, SANS valeurs)"
    absentes=0
    while IFS= read -r nom; do
      nom="${nom%%=*}"; nom="$(echo "$nom" | tr -d '[:space:]\r')"
      [ -z "$nom" ] && continue
      case "$nom" in RAILWAY_*|PORT) continue ;; esac
      if [ -z "$(valeur "$nom")" ]; then alerte "absente du .env : $nom"; absentes=$((absentes + 1)); fi
    done < "$2"
    [ $absentes -eq 0 ] && ok "toutes les variables Railway sont présentes" || echec "$absentes variable(s) à reporter" ;;
  *) sed -n '2,14p' "$0"; exit 1 ;;
esac
