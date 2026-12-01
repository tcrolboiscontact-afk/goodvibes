# Démarrer Goodvibes sur ton PC

Guide pas à pas pour lancer le jeu en local et y jouer depuis des téléphones
connectés au même wifi. Les commandes se tapent dans PowerShell, dans le dossier
`C:\Users\timot\Documents\Musicover`.

## 1. Prérequis (une seule fois)

- **Node.js 22** : `node --version` doit afficher `v22.x`.
- **pnpm** : dans un PowerShell **ouvert en administrateur**, tape `corepack enable`.
  Ensuite `pnpm --version` doit afficher un numéro.
- **PostgreSQL 17** : installé, avec le service « postgresql-x64-17 » démarré
  (Services Windows). Tu as choisi un mot de passe pour l'utilisateur `postgres`
  pendant l'installation : il te servira à l'étape 3.

## 2. Créer la base (une seule fois)

```powershell
& "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres musicover
```

Le mot de passe de `postgres` est demandé.

## 3. Fichier `.env` (une seule fois)

Copie `.env.example` en `.env` (à la racine du projet) puis remplace la ligne
`DATABASE_URL=` par :

```
DATABASE_URL=postgres://postgres:TON_MOT_DE_PASSE@localhost:5432/musicover
```

Le fichier `.env` reste sur ton PC : il est ignoré par git et ne doit jamais être
partagé.

## 4. Lancer le jeu

```powershell
pnpm install
pnpm dev
```

- Le serveur applique tout seul les migrations de la base au démarrage.
- Ouvre http://localhost:5173 sur le PC.

**Sans PostgreSQL** (essai rapide) : `pnpm dev:memory` lance le jeu avec une base
temporaire en mémoire, effacée à chaque arrêt. Pratique pour une démo, pas pour
jouer « pour de vrai ».

Pour arrêter : `Ctrl + C` dans la fenêtre PowerShell.

## 4 bis. Recherche de morceaux

Par défaut, la recherche interroge le catalogue Apple réel (API publique
iTunes Search, sans compte ni clé) : le PC doit avoir accès à internet.
Apple limite à environ 20 recherches par minute ; en cas de message
« réessaie dans une minute », patiente un peu.

- Hors ligne : ajoute `MUSIC_SOURCE=demo` dans `.env` (catalogue de
  démonstration d'environ 550 titres connus, sans son).
- Plus tard, avec un compte Apple Developer : renseigne `APPLE_TEAM_ID`,
  `APPLE_KEY_ID` et `APPLE_PRIVATE_KEY_PATH` (chemin du fichier .p8, à garder
  hors du dossier du projet) ; l'API Apple Music officielle sera utilisée.

## 4 ter. Activer la connexion Google (facultatif)

Sans cette étape, le jeu marche en mode invité et le bouton Google est
caché.

1. Va sur https://console.cloud.google.com, crée un projet « Goodvibes ».
2. **API et services → Écran de consentement OAuth** : type « Externe »,
   nom de l'application « Goodvibes », ton e-mail. Champs d'application :
   `openid`, `email`, `profile` (rien d'autre). En mode « Test », ajoute
   les adresses Google des personnes qui pourront se connecter.
3. **API et services → Identifiants → Créer des identifiants → ID client
   OAuth** : type « Application Web ».
   - Origine JavaScript autorisée : `http://localhost:5173`
   - URI de redirection autorisé : `http://localhost:5173/api/auth/google/callback`
   - (production, plus tard : `https://musicover.laclassedecrol.fr/api/auth/google/callback`)
4. Copie l'ID client et le code secret dans `.env` :
   `GOOGLE_CLIENT_ID=...` et `GOOGLE_CLIENT_SECRET=...` (jamais dans git),
   puis relance le serveur.

**Important :** Google refuse une adresse IP privée comme
`http://192.168.1.16:5173` en URI de redirection. En local, la connexion
Google marche donc seulement sur le PC, via `http://localhost:5173`. Pour
les téléphones, il faudra le vrai nom de domaine (hébergement, voir
docs/DEPLOIEMENT.md) ou un tunnel HTTPS. Les téléphones peuvent toujours
jouer en invité.

## 5. Jouer depuis un téléphone

1. Le téléphone doit être sur **le même wifi** que le PC.
2. Trouve l'adresse IP du PC : `ipconfig`, ligne « Adresse IPv4 » de la carte wifi
   (par exemple `192.168.1.16`). Au lancement, Vite l'affiche aussi sur la ligne
   « Network ».
3. Sur le téléphone, ouvre `http://192.168.1.16:5173` (avec ton IP).
4. Le QR code de la ROOM ne pointe jamais vers `localhost` : si tu as ouvert le
   jeu en `localhost` sur le PC, le serveur détecte tout seul l'adresse Wi-Fi ou
   Ethernet du PC (il ignore les cartes VPN comme NordLynx, WSL, Hyper-V,
   VirtualBox). L'adresse est aussi écrite en clair sous le QR code, pour la
   taper à la main.
5. Si la détection se trompe (plusieurs réseaux, tunnel…), indique l'adresse à
   utiliser dans `.env` : `PUBLIC_BASE_URL=http://192.168.1.16:5173`, puis
   relance `pnpm dev`.

### NordVPN

NordVPN peut bloquer les connexions venant du réseau local. Si le téléphone
n'arrive pas à joindre le PC : déconnecte NordVPN, ou désactive « Invisibilité
sur le réseau local » dans ses paramètres. Test rapide depuis le téléphone :
`http://192.168.1.16:5173/api/health` doit afficher `"ok":true`.

Seul le port **5173** est nécessaire : l'API et le temps réel passent par lui.

### Pare-feu Windows

Au premier lancement, Windows peut demander d'autoriser **Node.js** : coche
**Réseaux privés** et valide. Si le téléphone n'arrive pas à se connecter :

- vérifie que ton wifi est en profil « Privé » (Paramètres → Réseau et Internet →
  Wi-Fi → ton réseau → Type de profil réseau : Privé) ;
- Paramètres → Confidentialité et sécurité → Sécurité Windows → Pare-feu →
  Autoriser une application → Node.js → coche « Privé ».

### Le son pendant la partie

Seul l'appareil du MDJ joue la musique (extraits Apple d'environ 30 s). Monte
le volume du téléphone ou de l'ordinateur du MDJ. Si le navigateur bloque le
son, un bouton « Activer le son sur cet appareil » apparaît : touche-le une
fois. Avec `MUSIC_SOURCE=demo`, la partie se joue sans son.

### Photo depuis le téléphone

Le bouton « Prendre une photo » ouvre l'appareil photo du téléphone, même en
`http://` (pas besoin de HTTPS). « Importer » ouvre la galerie.

## 6. Vérifier que tout va bien (facultatif)

```powershell
pnpm lint
pnpm typecheck
pnpm test
```

Les tests n'ont pas besoin de PostgreSQL : ils utilisent une base en mémoire.

## 7. Dépannage

| Problème | Solution |
|---|---|
| `pnpm` n'est pas reconnu | PowerShell en administrateur : `corepack enable`, puis rouvre PowerShell. |
| `DATABASE_URL manquant` | Le fichier `.env` n'existe pas ou la ligne est vide (étape 3). |
| `password authentication failed` | Mauvais mot de passe dans `DATABASE_URL`. |
| `database "musicover" does not exist` | Refaire l'étape 2. |
| `connect ECONNREFUSED 127.0.0.1:5432` | Le service PostgreSQL est arrêté : Services Windows → postgresql-x64-17 → Démarrer. |
| `Port 5173 is in use` / `EADDRINUSE :3000` | Un ancien lancement tourne encore : ferme l'autre fenêtre ou redémarre le PC. |
| Le téléphone ne charge pas la page | Même wifi ? Bonne IP ? Pare-feu (section 5) ? |
| « Session introuvable » | La session est propre à chaque appareil et à chaque ROOM : rejoins la ROOM avec le code. |

## Mises à jour du projet

Après une mise à jour du code : `pnpm install` puis `pnpm dev`. Les nouvelles
migrations de base sont appliquées automatiquement au démarrage du serveur
(ou à la main avec `pnpm db:migrate`).
