#!/usr/bin/env bash
# Vérifie qu'aucune image ne contient de fichier .env, de base locale ou de variable sensible figée.
set -euo pipefail
statut=0
for image in "$@"; do
  if docker run --rm --entrypoint sh "$image" -c 'find / -xdev -not -path "*/node_modules/*" \( -name ".env" -o -name "*.env" -o -name "kairos.db" -o -name "*.sqlite" \) 2>/dev/null | head -5' | grep -q .; then
    echo "ÉCHEC : fichier sensible dans $image"; statut=1
  fi
  if docker image inspect "$image" --format '{{range .Config.Env}}{{println .}}{{end}}' \
      | grep -Eiq '^(JWT_SECRET|FERNET_KEY|[A-Z_]*(API_KEY|SECRET|PASSWORD|TOKEN))=.+'; then
    echo "ÉCHEC : variable sensible figée dans $image"; statut=1
  fi
done
[ "$statut" = 0 ] && echo "Images : aucun secret."
exit "$statut"
