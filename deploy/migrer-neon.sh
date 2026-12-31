#!/usr/bin/env bash
# Copie la base Neon vers ce serveur. Neon est seulement lu, jamais modifié.
# La base de ce serveur est REMPLACÉE (une sauvegarde est faite juste avant).
set -euo pipefail
cd "$(dirname "$0")"

echo "Colle l'adresse de connexion Neon (DATABASE_URL de Render), puis Entrée."
read -rsp "Elle ne s'affiche pas : " NEON_URL; echo
NEON_URL="$(printf %s "$NEON_URL" | tr -d "[:space:]\"'")"
case "$NEON_URL" in postgres://*|postgresql://*) ;; *) echo "Cette adresse ne commence pas par postgresql://"; exit 1 ;; esac
# L'adresse « pooler » de Neon ne convient pas à une copie complète.
export NEON_URL="${NEON_URL/-pooler./.}"

dc() { docker compose "$@"; }
outil() { dc run --rm -T --no-deps -e NEON_URL sauvegarde "$@"; }
local_sql() { dc exec -T db psql -U goodvibes -d "$1" -v ON_ERROR_STOP=1 -qAt; }

echo "== Vérification de Neon"
version=$(outil sh -c 'psql "$NEON_URL" -Atc "show server_version_num"')
echo "Neon répond (PostgreSQL $((version / 10000)))."
if [ "$version" -ge 180000 ]; then
  echo "Neon est plus récent que ce serveur (17). Remplace postgres:17-alpine dans compose.yml avant de continuer, voir le guide."; exit 1
fi

echo "== Copie de Neon"
outil sh -c 'pg_dump "$NEON_URL" -Fc --no-owner --no-acl -n public -n drizzle -f /sauvegardes/neon.dump && pg_restore -l /sauvegardes/neon.dump >/dev/null'
chmod 600 sauvegardes/neon.dump

echo "== Sauvegarde de la base actuelle, puis remplacement"
dc exec -T sauvegarde sh /sauvegarde.sh
dc stop app
trap 'dc start app >/dev/null 2>&1 || true' EXIT
# La copie est montée à côté : la base actuelle n'est retirée qu'une fois la copie complète.
local_sql postgres <<<'drop database if exists goodvibes_neuve with (force); create database goodvibes_neuve; '
local_sql goodvibes_neuve <<<'drop schema public cascade;'
outil sh -c 'pg_restore --exit-on-error --no-owner --no-acl -d goodvibes_neuve /sauvegardes/neon.dump'

echo "== Vérification : nombre de lignes par table"
compte="select format('select %L || count(*) from %I.%I;', schemaname||'.'||tablename||' ', schemaname, tablename) from pg_tables where schemaname in ('public','drizzle') order by 1"
cat >sauvegardes/.compte.sql <<<"$compte \\gexec"
outil sh -c 'psql "$NEON_URL" -AtX -f /sauvegardes/.compte.sql' >sauvegardes/.neon.txt
outil sh -c 'psql -d goodvibes_neuve -AtX -f /sauvegardes/.compte.sql' >sauvegardes/.ici.txt
if ! diff sauvegardes/.neon.txt sauvegardes/.ici.txt; then
  echo "Les deux bases diffèrent (lignes ci-dessus). Si Render tourne encore, suspends-le puis relance ce script. Rien n'a été remplacé."
  rm -f sauvegardes/.compte.sql sauvegardes/.neon.txt sauvegardes/.ici.txt
  exit 1
fi
echo "$(wc -l <sauvegardes/.ici.txt) tables identiques."
grep -E 'public\.(users|user_profiles|online_)' sauvegardes/.ici.txt || true
rm -f sauvegardes/.compte.sql sauvegardes/.neon.txt sauvegardes/.ici.txt

local_sql postgres <<'SQL'
drop database if exists goodvibes_avant with (force);
select pg_terminate_backend(pid) from pg_stat_activity where datname = 'goodvibes';
alter database goodvibes rename to goodvibes_avant;
alter database goodvibes_neuve rename to goodvibes;
drop database goodvibes_avant with (force);
SQL
dc up -d --wait app
trap - EXIT
echo "Migration terminée : les comptes et les cartes sont sur ce serveur."
