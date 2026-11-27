#!/usr/bin/env bash
# Test de démarrage et de santé de la pile Docker (CI ou poste de dev avec Docker).
# MySQL → migrations (108 tables) → API (GET /api/ = 200) → frontend (GET / = 200, /api proxyfié).
set -euo pipefail
cd "$(dirname "$0")/../.."
COMPOSE="docker compose -f infrastructure_securite/docker/compose.dev.yml"
nettoyer() { $COMPOSE logs --no-color --tail=80 || true; $COMPOSE down -v --remove-orphans || true; }
trap nettoyer EXIT

# Variables minimales : aucune clé réelle de fournisseur (les intégrations restent en repli).
cat > infrastructure_securite/docker/.env <<EOF
JWT_SECRET=${JWT_SECRET:-ci-jwt-secret-pour-le-test-de-demarrage-uniquement}
ENV=dev
EOF

$COMPOSE up -d --build mysql migrations zayado-api zayado-frontend
$COMPOSE wait migrations
test "$($COMPOSE ps -a --format '{{.ExitCode}}' migrations)" = "0"
$COMPOSE logs --no-color migrations | grep -q "110/110 tables présentes"

for i in $(seq 1 60); do
  curl -fsS http://127.0.0.1:8001/api/ >/dev/null && break
  sleep 2
done
curl -fsS http://127.0.0.1:8001/api/ >/dev/null
for i in $(seq 1 30); do
  curl -fsS http://127.0.0.1:8080/ >/dev/null && break
  sleep 2
done
curl -fsS http://127.0.0.1:8080/ | grep -qi "<html"
# Le proxy /api du frontend atteint l'API privée.
curl -fsS http://127.0.0.1:8080/api/ >/dev/null
# Une route protégée refuse sans jeton (sécurité de base de bout en bout).
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/api/processus)" = "401"
echo "Démarrage et santé : OK"
