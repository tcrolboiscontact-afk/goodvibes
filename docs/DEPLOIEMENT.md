# Mettre Goodvibes en ligne — guide pas à pas

> Depuis le 31/12/2026, Tim passe sur un serveur loué : [DEPLOIEMENT_VPS.md](DEPLOIEMENT_VPS.md).
>
> **Le jeu ne démarre plus et les Logs de Render disent « exceeded the quota »** : c'est la base Neon.
> Passer Neon au plan Launch (à l'usage) ou attendre le mois suivant, puis Manual Deploy dans Render.

Cible validée par Tim (30/11/2026) : **Render** (offre gratuite) pour le jeu,
**Neon** (offre gratuite) pour la base PostgreSQL, adresse
**https://musicover.laclassedecrol.fr** (domaine chez Hostinger).

Un seul service Render fait tout : il sert le site et l'API sur la même
adresse. Les migrations de la base s'appliquent toutes seules au démarrage.

> Avant d'ouvrir le jeu au public : le point juridique Apple (extraits dans
> un jeu) reste ouvert, voir `OPEN_QUESTIONS.md` §1.

---

## Étape 1 — La base de données (Neon)

1. Va sur https://neon.tech et crée un compte (connexion avec Google ou GitHub possible).
2. **Create project** : nom `musicover`, PostgreSQL 17, région
   **AWS Europe Central 1 (Frankfurt)** (la même région que Render).
3. Sur le tableau de bord du projet, bouton **Connect** : copie la chaîne
   de connexion. Elle ressemble à
   `postgresql://utilisateur:motdepasse@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`.
   Elle doit contenir **`sslmode=require`**.
4. Garde-la pour l'étape 3. **Ne l'écris jamais dans le projet ni dans git** :
   tu la colleras directement dans Render.

## Étape 2 — Le code sur GitHub (dépôt privé)

Render récupère le code depuis GitHub.

1. Crée un compte sur https://github.com si tu n'en as pas.
2. Dépôt privé déjà créé par Tim : **https://github.com/tcrolboiscontact-afk/goodvibes**
   (le nom du dépôt diffère du nom du jeu, c'est voulu).
3. Claude y a poussé la branche `main`.
   La première fois, Windows ouvre une fenêtre de connexion GitHub dans ton
   navigateur : valide-la.

Le fichier `.env` (mots de passe locaux) est ignoré par git : il ne part
jamais sur GitHub.

## Étape 3 — Le service (Render)

1. Va sur https://render.com, crée un compte **avec GitHub** (plus simple).
2. **New → Blueprint**, choisis le dépôt `goodvibes`. Render lit le fichier
   `render.yaml` du projet et propose un service web **musicover**
   (offre Free, région Frankfurt).
3. Render demande les variables marquées secrètes :
   - `DATABASE_URL` : colle la chaîne Neon de l'étape 1.
   - `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (notifications, facultatif) : générées une fois avec `npx web-push generate-vapid-keys` ; vides = notifications masquées (voir `docs/EN_LIGNE.md`)
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` : laisse vide pour l'instant
     (voir étape 5). Sans elles, le jeu marche en mode invité.
4. Valide. Le premier déploiement prend quelques minutes. À la fin, le jeu
   répond sur `https://musicover-xxxx.onrender.com` (adresse affichée par
   Render). Test : `https://musicover-xxxx.onrender.com/api/health` doit
   afficher `{"ok":true,...}`.

Déjà renseignées par `render.yaml` : `NODE_ENV=production`,
`WEB_DIST_DIR=../web/dist`, `PUBLIC_BASE_URL=https://musicover.laclassedecrol.fr`,
`CORS_ORIGINS=https://musicover.laclassedecrol.fr`, `MUSIC_SOURCE=itunes`,
vérification de santé `/api/health`, Node 22.

*Alternative* : le `Dockerfile` du projet permet un déploiement par image
(Render → New → Web Service → « Docker »), avec les mêmes variables.

## Étape 4 — L'adresse musicover.laclassedecrol.fr (Hostinger + Render)

1. Dans Render : service **musicover → Settings → Custom Domains → Add**,
   saisis `musicover.laclassedecrol.fr`. Render indique la cible, du type
   `musicover-xxxx.onrender.com`.
2. Dans Hostinger : **Domaines → laclassedecrol.fr → DNS / Nameservers →
   Gérer les enregistrements DNS**, ajoute :
   - Type : **CNAME**
   - Nom : **musicover**
   - Cible : **musicover-xxxx.onrender.com** (celle donnée par Render)
   - TTL : par défaut
3. Reviens dans Render et clique **Verify**. Le certificat HTTPS est créé
   automatiquement (de quelques minutes à quelques heures, le temps que le
   DNS se propage).
4. Le jeu est alors sur **https://musicover.laclassedecrol.fr**. Les QR codes
   utiliseront cette adresse.

## Étape 5 — Connexion Google en production (facultatif)

Dans Google Cloud Console (voir aussi `DEMARRAGE.md`, section « Activer la
connexion Google ») :

- **ID client OAuth → Origines JavaScript autorisées** :
  `https://musicover.laclassedecrol.fr`
- **URI de redirection autorisés** :
  `https://musicover.laclassedecrol.fr/api/auth/google/callback`
- Copie l'ID client et le secret dans Render (**Environment** du service :
  `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`), puis **Manual Deploy**.
- Tant que l'écran de consentement est en mode « Test », seules les
  adresses Google ajoutées comme testeurs peuvent se connecter.

## Mettre à jour le jeu

Chaque nouveau commit poussé sur la branche `main` redéploie
automatiquement le service.

## Limites des offres gratuites (à vérifier sur leurs sites)

- **Render Free** : le service **s'endort après environ 15 min sans
  visite** ; la première visite suivante prend ~1 min (réveil). Ouvre le
  jeu quelques minutes avant la soirée. Les parties en cours reprennent
  leurs minuteurs au réveil (échéances stockées en base). Heures
  d'exécution mensuelles limitées.
- **Neon Free** : stockage limité (de l'ordre de 0,5 Go, largement assez :
  les ROOM sont purgées 24 h après fermeture) ; la base se met en veille
  sans activité et se réveille en quelques secondes.
- **iTunes Search** : environ 20 recherches par minute pour tout le
  serveur. La recherche entre amis interroge d'abord le catalogue du mode
  en ligne (aucun appel à Apple) ; au-delà de 18 appels par minute, les
  suivants attendent leur tour (20 s au plus) avant qu'un message demande
  de patienter.

## Sécurité en production (déjà en place)

- HTTPS fourni par Render ; cookies de compte `Secure` en production.
- Le serveur fait confiance au proxy Render pour l'adresse des clients
  (limites de débit correctes).
- CORS limité à `https://musicover.laclassedecrol.fr`.
- Connexion chiffrée à Neon (`sslmode=require`).
- Journaux sans jetons ni secrets (en-têtes `authorization`, cookies masqués).

## Sauvegardes

Les données de partie sont temporaires (purge 24 h après fermeture). Neon
garde un historique de restauration limité sur l'offre gratuite : vérifier
sa durée dans la console Neon. Les comptes (pseudo, photo par défaut) n'ont
pas d'autre sauvegarde.
