# Héberger Goodvibes sur un VPS (guide pas à pas)

Choix de Tim (31/12/2026) : quitter Render et Neon pour un **VPS KVM chez
Dyjix**. Le KVM 2 (2 Go de mémoire, 15 Go) suffit mais laisse peu de place sur
le disque ; le KVM 4 (4 Go, 30 Go) est plus confortable. Le guide marche avec
tout autre VPS sous Ubuntu ou Debian.

Compte environ une heure. Le serveur fait tourner quatre éléments :

| Élément | Rôle |
|---|---|
| `app` | le jeu (site, API, temps réel) |
| `db` | la base PostgreSQL, qui remplace Neon ; jamais accessible depuis Internet |
| `caddy` | le HTTPS automatique et la compression |
| `sauvegarde` | une copie de la base chaque nuit |

## Avant de commencer

Dans Render, service **musicover > Environment**, garde sous la main :

- `DATABASE_URL` (l'adresse de la base Neon)
- `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET`
- `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY`. Reprends **les mêmes** : avec de
  nouvelles clés, les téléphones déjà inscrits ne recevraient plus de
  notifications.

Ne les envoie à personne et ne les écris pas dans le projet : tu les colleras
directement sur le serveur.

## Étape 1 : commander le serveur

1. Sur https://dyjix.eu/offres/vps/kvm/, prends le KVM 2 ou le KVM 4, payé au
   mois, système **Ubuntu 24.04** (à défaut Debian 12), sans option payante.
   Vérifie au panier le total et l'absence de frais de départ.
2. Une fois le serveur livré (leurs conditions parlent de 72 h au plus), note
   l'**adresse IP**, l'**utilisateur** (en général `root`) et le **mot de passe**
   donnés dans leur e-mail ou leur espace client.

## Étape 2 : se connecter au serveur

Sur ton PC, ouvre **PowerShell** et tape, avec ta propre adresse IP :

```
ssh root@ADRESSE_IP
```

Si l'utilisateur n'est pas `root`, remplace-le dans la commande, puis tape
`sudo -i` une fois connecté.

Réponds `yes` à la première question, puis colle le mot de passe (clic droit
pour coller ; rien ne s'affiche, c'est normal). Toutes les commandes suivantes
se tapent dans cette fenêtre.

Choisis tout de suite un nouveau mot de passe long, et garde-le :

```
passwd
```

## Étape 3 : installer Goodvibes

```
apt-get update && apt-get install -y git
git clone https://github.com/tcrolboiscontact-afk/goodvibes /opt/goodvibes
bash /opt/goodvibes/deploy/installer.sh
```

Le script installe Docker et le pare-feu, puis te demande l'adresse du site
(Entrée pour `musicover.laclassedecrol.fr`) et les quatre valeurs Google et
VAPID. Il invente lui-même le mot de passe de la base. La première
construction prend quelques minutes et se termine par « Goodvibes tourne ».

En cas d'erreur de saisie : `nano /opt/goodvibes/deploy/.env`, corrige,
enregistre (Ctrl+O, Entrée, Ctrl+X), puis relance `installer.sh`.

## Étape 4 : récupérer les données de Neon

La base Neon doit être accessible. Si son quota est dépassé, passe-la au plan
**Launch** (Billing) ou attends la remise à zéro du mois.

1. Dans Render, service **musicover > Settings > Suspend Web Service**, pour
   que rien ne change dans la base pendant la copie. Le site est coupé
   jusqu'à la fin de l'étape 5.
2. Sur le serveur :

```
bash /opt/goodvibes/deploy/migrer-neon.sh
```

3. Colle l'adresse Neon (`DATABASE_URL`). Le script copie tout, compare le
   nombre de lignes de chaque table et ne remplace la base du serveur que si
   tout est identique. Neon est seulement lu.

Comptes, cartes, Disques, salles, avatars et connexions en cours sont
conservés. Les joueurs restent connectés si l'adresse du site ne change pas ;
sinon ils se reconnectent une fois.

Tu as déjà un export (`goodvibes-neon.dump`) ? Depuis PowerShell sur ton PC :

```
scp $HOME\Documents\goodvibes-neon.dump root@ADRESSE_IP:/opt/goodvibes/deploy/sauvegardes/
```

puis, sur le serveur : `bash /opt/goodvibes/deploy/restaurer.sh goodvibes-neon.dump`

Si le script annonce que Neon est plus récent que PostgreSQL 17, arrête-toi là
et demande à Claude.

## Étape 5 : diriger l'adresse vers le serveur (Hostinger)

Dans Hostinger : **Domaines > laclassedecrol.fr > DNS**.

1. S'il existe un enregistrement nommé `musicover` (CNAME, A ou AAAA), **supprime-le**.
2. **Ajoute** un enregistrement : type **A**, nom `musicover`, valeur
   l'**adresse IP du serveur**, TTL 300.

Au bout de quelques minutes (parfois une heure ou deux), ouvre
https://musicover.laclassedecrol.fr. Le certificat HTTPS se crée tout seul dès
que l'adresse pointe au bon endroit. Pour ne pas attendre le prochain essai :

```
cd /opt/goodvibes/deploy && docker compose restart caddy
```

Si le jeu était utilisé à une autre adresse (`....onrender.com`), ajoute la
nouvelle dans Google Cloud Console, ID client OAuth : origine
`https://musicover.laclassedecrol.fr` et URI de redirection
`https://musicover.laclassedecrol.fr/api/auth/google/callback`.

## Étape 6 : vérifier

- [ ] https://musicover.laclassedecrol.fr/api/health affiche `{"ok":true,...}`
- [ ] Ton compte s'ouvre, avec tes cartes et tes Disques
- [ ] La connexion Google fonctionne
- [ ] Une partie entre amis se lance avec deux téléphones
- [ ] Une partie en ligne se lance et le son démarre

**Garde Render suspendu et Neon intact pendant deux semaines** avant de les
supprimer. Pour revenir en arrière, remets le CNAME chez Hostinger et réactive
le service Render. Ce qui a été joué sur le nouveau serveur entre-temps ne
serait pas dans Neon.

## Mettre à jour le jeu

À la demande :

```
bash /opt/goodvibes/deploy/mettre-a-jour.sh
```

Automatiquement, comme sur Render, quelques minutes après chaque changement
sur `main` (à activer une seule fois) :

```
echo '*/5 * * * * root bash /opt/goodvibes/deploy/mettre-a-jour.sh --auto >>/var/log/goodvibes.log 2>&1' > /etc/cron.d/goodvibes
```

La base est sauvegardée avant chaque mise à jour. Si la nouvelle version ne se
construit pas, l'ancienne continue de tourner. Le jeu redémarre en quelques
secondes : évite de mettre à jour pendant une soirée.

## Sauvegardes

Une copie de la base chaque nuit à 3 h UTC, dans
`/opt/goodvibes/deploy/sauvegardes` : les 14 dernières, plus la dernière de
chaque mois pendant un an.

**Elles sont sur le même serveur que le jeu.** Pour survivre à une panne du
serveur, copie-les de temps en temps sur ton PC, dans PowerShell :

```
scp -r root@ADRESSE_IP:/opt/goodvibes/deploy/sauvegardes $HOME\Documents\goodvibes-sauvegardes
```

Remettre une sauvegarde en place (sans nom de fichier, le script affiche la
liste) :

```
bash /opt/goodvibes/deploy/restaurer.sh NOM_DU_FICHIER.dump
```

## En cas de souci

Place-toi d'abord dans le dossier : `cd /opt/goodvibes/deploy`

| Besoin | Commande |
|---|---|
| Voir si tout tourne | `docker compose ps` |
| Lire les messages du jeu | `docker compose logs --tail 100 app` |
| Lire les messages du HTTPS | `docker compose logs --tail 50 caddy` |
| Redémarrer le jeu | `docker compose restart app` |
| Voir la place restante | `df -h /` |
| Voir la mémoire utilisée | `docker stats --no-stream` |

N'utilise jamais `docker compose down -v` : le `-v` efface la base.

## Ce qui réduit le trafic (aussi valable sur Render)

- Le code du site part compressé (brotli) : le fichier principal passe de
  736 Ko à 188 Ko.
- Les images restent sept jours sur l'appareil, puis sont seulement
  revérifiées. **Pour remplacer une image et que tout le monde la voie tout de
  suite, change son nom ou son dossier** (`lounge/v1` devient `lounge/v2`).
- L'extrait d'une carte réécoutée depuis la Collection reste une journée sur
  l'appareil. En partie en ligne, l'extrait passe toujours par le serveur sans
  être gardé.

## Sécurité

- Seuls les ports 22, 80 et 443 sont ouverts ; la base n'est pas exposée.
- `fail2ban` bloque les essais répétés de mot de passe SSH, et les mises à jour
  de sécurité d'Ubuntu s'installent seules.
- Les secrets sont dans `/opt/goodvibes/deploy/.env`, lisible par
  l'administrateur seulement et ignoré par git.
