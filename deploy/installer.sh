#!/usr/bin/env bash
# Première installation de Goodvibes sur un serveur Ubuntu ou Debian neuf.
# Peut être relancé sans danger : ce qui existe déjà est gardé.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "Lance ce script avec sudo : sudo bash $0"; exit 1; }

echo "== Mises à jour de sécurité et pare-feu"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl git ufw fail2ban unattended-upgrades openssl
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' >/etc/apt/apt.conf.d/20auto-upgrades
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443
ufw --force enable

if ! command -v docker >/dev/null; then
  echo "== Installation de Docker"
  curl -fsSL https://get.docker.com | sh
fi

if [ -z "$(swapon --show)" ] && [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 5000000 ]; then
  echo "== Mémoire de secours (2 Go), utile pendant la construction du site"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

if [ ! -f .env ]; then
  echo
  echo "== Réglages (Entrée pour laisser vide ou garder la valeur entre crochets)"
  read -rp "Adresse du site [musicover.laclassedecrol.fr] : " domaine
  read -rp "GOOGLE_CLIENT_ID : " google_id
  read -rsp "GOOGLE_CLIENT_SECRET (ne s'affiche pas) : " google_secret; echo
  read -rp "VAPID_PUBLIC_KEY : " vapid_public
  read -rsp "VAPID_PRIVATE_KEY (ne s'affiche pas) : " vapid_private; echo
  umask 077
  {
    echo "DOMAINE=${domaine:-musicover.laclassedecrol.fr}"
    echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
    # Guillemets simples : Docker Compose garde alors la valeur telle quelle.
    echo "GOOGLE_CLIENT_ID='$google_id'"
    echo "GOOGLE_CLIENT_SECRET='$google_secret'"
    echo "VAPID_PUBLIC_KEY='$vapid_public'"
    echo "VAPID_PRIVATE_KEY='$vapid_private'"
    echo "VAPID_SUBJECT="
  } >.env
  umask 022
fi

mkdir -p sauvegardes && chmod 700 sauvegardes
echo "== Construction et démarrage (quelques minutes la première fois)"
docker compose up -d --build --wait
echo
echo "Goodvibes tourne. Étape suivante du guide : récupérer les données de Neon."
