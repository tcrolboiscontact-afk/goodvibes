#!/usr/bin/env bash
# Remet une sauvegarde en place : sudo bash deploy/restaurer.sh goodvibes_2027-01-05_03h00m01.dump
set -euo pipefail
cd "$(dirname "$0")"
fichier=$(basename "${1:-}")
if [ -z "$fichier" ] || [ ! -f "sauvegardes/$fichier" ]; then
  echo "Sauvegardes disponibles :"; ls -1 sauvegardes; exit 1
fi
read -rp "Remplacer la base actuelle par $fichier ? Écris oui : " reponse
[ "$reponse" = oui ] || exit 1
# Copie à part : le ménage des vieilles sauvegardes ne doit pas effacer celle-ci.
cp "sauvegardes/$fichier" sauvegardes/.a-restaurer
docker compose exec -T sauvegarde sh /sauvegarde.sh
docker compose stop app
trap 'docker compose start app >/dev/null 2>&1 || true; rm -f sauvegardes/.a-restaurer' EXIT
sql() { docker compose exec -T db psql -U goodvibes -d "$1" -v ON_ERROR_STOP=1 -q; }
sql postgres <<<'drop database if exists goodvibes_neuve with (force); create database goodvibes_neuve;'
sql goodvibes_neuve <<<'drop schema public cascade;'
docker compose exec -T sauvegarde pg_restore --exit-on-error --no-owner --no-acl -d goodvibes_neuve /sauvegardes/.a-restaurer
sql postgres <<<'drop database goodvibes with (force); alter database goodvibes_neuve rename to goodvibes;'
docker compose up -d --wait app
echo "Sauvegarde $fichier remise en place."
