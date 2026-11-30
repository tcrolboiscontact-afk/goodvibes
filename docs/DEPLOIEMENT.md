# Déploiement --- Musicover (cible, non déployé)

Rien n'est déployé pour l'instant. Ce document décrit la mise en ligne
prévue (VALIDÉ : Render gratuit + Neon gratuit). **Avant toute mise en
ligne publique**, lever le point juridique Apple (OPEN_QUESTIONS.md §1) et
valider la politique de rétention (PROPOSITION actuelle : 24 h).

## 1. Base de données (Neon)

1. Créer un projet Neon (PostgreSQL), région Europe.
2. Récupérer l'URL de connexion **avec** `sslmode=require` : c'est
   `DATABASE_URL`.
3. Les migrations s'appliquent automatiquement au démarrage du serveur
   (dossier `apps/server/drizzle/`). Elles peuvent aussi être lancées à la
   main : `pnpm db:migrate`.

## 2. Serveur (Render, « Web Service »)

-   Runtime : Node 22.
-   Build : `corepack enable && pnpm install --frozen-lockfile && pnpm build`
-   Start : `pnpm start`
-   Variables d'environnement :

| Variable | Valeur |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | URL Neon (secret) |
| `PUBLIC_BASE_URL` | URL publique Render, ex. `https://musicover.onrender.com` |
| `CORS_ORIGINS` | même URL |
| `WEB_DIST_DIR` | `../web/dist` (le serveur sert aussi le front) |
| `MUSIC_SOURCE` | `itunes` (développement) ou `apple-music` |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY_PATH` | seulement avec un compte Apple Developer ; la clé `.p8` en « Secret File » Render, jamais dans le dépôt |

-   HTTPS : fourni par Render (obligatoire en production).
-   Un seul service : le front est servi par le serveur (même origine, pas
    de CORS à ouvrir).
-   Offre gratuite : le service s'endort après inactivité ; le premier
    chargement peut prendre ~1 min. Les minuteurs de partie sont réarmés au
    réveil à partir des échéances stockées en base.

## 3. Sauvegardes

-   Les données sont temporaires (purge 24 h après fermeture, PROPOSITION).
-   S'appuyer sur l'historique de restauration de Neon ; vérifier la durée
    offerte par l'offre choisie et la documenter ici. Aucune sauvegarde ne
    doit conserver les photos au-delà de la durée de rétention décidée.

## 4. Journaux et supervision

-   Journaux JSON (pino) de Fastify. Champs masqués : en-tête
    `authorization`, cookies, `token`, `reconnectTokenHash`.
-   Aucun pseudo, photo, jeton ni clé n'est journalisé volontairement ;
    le journal d'audit (`room_events`) ne contient que des identifiants
    techniques et des compteurs.
-   Santé : `GET /api/health`.

## 5. Vérifications avant ouverture au public

-   [ ] Autorisation Apple écrite (extraits dans un jeu).
-   [ ] Rétention et purge validées par Tim ; mention d'information sur les
    photos (RGPD) relue.
-   [ ] Tests manuels iOS Safari et Android Chrome (photo, vote, son sur
    l'écran principal).
-   [ ] Limites de débit adaptées (création de ROOM, recherche, reconnexion).
