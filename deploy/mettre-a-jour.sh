#!/usr/bin/env bash
# Installe la dernière version de la branche main. Avec --auto : ne fait rien s'il n'y a pas de nouveauté.
set -euo pipefail
cd "$(dirname "$0")"
# Une seule mise à jour à la fois.
exec 9>/tmp/goodvibes-mise-a-jour.lock
flock -n 9 || { echo "Une mise à jour est déjà en cours."; exit 0; }

git fetch -q origin main
ancien=$(git rev-parse HEAD)
nouveau=$(git rev-parse origin/main)
derniere=$(cat .derniere-version 2>/dev/null || true)
if [ "${1:-}" = --auto ] && { [ "$ancien" = "$nouveau" ] || [ "$derniere" = "$nouveau" ]; }; then exit 0; fi
# Retenu avant l'essai : une version cassée n'est pas reconstruite toutes les cinq minutes.
echo "$nouveau" >.derniere-version

git merge -q --ff-only origin/main
echo "Version : $(git log -1 --format='%h %s')"
# La base peut changer de structure au démarrage : sauvegarde juste avant.
docker compose exec -T sauvegarde sh /sauvegarde.sh
docker compose build app
docker compose up -d --wait
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 || true
docker image prune -f >/dev/null
# Petit disque : les restes de construction de plus d'une semaine sont effacés.
docker builder prune -f --filter until=168h >/dev/null
echo "Goodvibes est à jour."
