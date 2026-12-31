#!/bin/sh
# Sauvegarde de la base (lancé dans le conteneur « sauvegarde »).
# Garde 14 sauvegardes quotidiennes, plus la dernière de chaque mois pendant un an.
set -eu
umask 077
DOSSIER=/sauvegardes

sauver() {
  # Premier démarrage : l'appli n'a pas encore créé ses tables, rien à sauver.
  if [ "$(psql -Atc "select to_regclass('drizzle.__drizzle_migrations') is null")" = t ]; then
    echo "Base encore vide, rien à sauvegarder."
    return 0
  fi
  jour=$(date +%Y-%m-%d_%Hh%Mm%S)
  tmp="$DOSSIER/.en-cours"
  if pg_dump -Fc --no-owner --no-acl -n public -n drizzle -f "$tmp" && pg_restore -l "$tmp" >/dev/null; then
    mv "$tmp" "$DOSSIER/goodvibes_$jour.dump"
    echo "Sauvegarde goodvibes_$jour.dump terminée."
    cp "$DOSSIER/goodvibes_$jour.dump" "$DOSSIER/mensuel_$(date +%Y-%m).dump"
    ls -1 "$DOSSIER"/goodvibes_*.dump | sort -r | tail -n +15 | while read -r f; do rm -f "$f"; done
    ls -1 "$DOSSIER"/mensuel_*.dump | sort -r | tail -n +13 | while read -r f; do rm -f "$f"; done
  else
    rm -f "$tmp"
    echo "ERREUR : la sauvegarde a échoué." >&2
    return 1
  fi
}

if [ "${1:-}" = boucle ]; then
  while true; do
    sauver || true
    # Toutes les nuits à 3 h UTC, quel que soit le moment du dernier démarrage.
    sleep $(( (86400 + 10800 - $(date +%s) % 86400) % 86400 + 1 ))
  done
else
  sauver
fi
