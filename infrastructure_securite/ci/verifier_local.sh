#!/usr/bin/env bash
# Mêmes vérifications que la CI, sur un poste de développement (Python 3.11 et dépendances installées).
set -euo pipefail
cd "$(dirname "$0")/../.."
( cd backend/zayado-backend && python -m pytest tests )
python tests/reference/inventaire.py --verifier
if command -v docker >/dev/null; then
  docker compose -f infrastructure_securite/docker/compose.dev.yml config -q && echo "Compose dev : valide"
fi
