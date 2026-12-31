# Goodvibes --- Documentation de développement

Cette documentation constitue la référence produit et technique de
Goodvibes. Elle est destinée aux développeurs et à Claude Code.

## Présentation

Goodvibes est un jeu musical multijoueur en présentiel. Un joueur crée
une ROOM et devient maître du jeu (MDJ). Chaque participant choisit des
musiques via Apple Music. Les extraits sont diffusés uniquement depuis
l'appareil du MDJ. Après chaque écoute, les joueurs devinent à qui
appartient la musique.

Le jeu est pensé d'abord pour les smartphones, avec un écran principal
facultatif. On peut jouer en invité ou avec un compte Google facultatif
(VALIDÉ (Tim, 30/11/2026)).

## Documents

  Fichier                    Contenu
  -------------------------- ----------------------------------------------
  `docs/VISION.md`              Vision, objectifs et périmètre
  `GAME_DESIGN.md`           Parcours et déroulement du jeu
  `GAME_RULES.md`            Règles, points, modes et cas particuliers
  `UX_UI.md`                 Interfaces, affichages et direction visuelle
  `TECH_ARCHITECTURE.md`     Architecture cible et exigences techniques
  `DATA_MODEL.md`            Données, entités et cycle de vie
  `API_SECURITY.md`          API, confidentialité et sécurité
  `IMPLEMENTATION_PLAN.md`   Phasage de réalisation et tests
  `OPEN_QUESTIONS.md`        Décisions restantes et risques à lever
  `CLAUDE.md`                Consignes de travail pour Claude Code

## Statut des décisions

-   **VALIDÉ** : décision explicitement prise.
-   **PROPOSITION** : recommandation à confirmer.
-   **À DÉCIDER** : information manquante, ne pas inventer.
-   **RISQUE / À VÉRIFIER** : point pouvant bloquer la mise en
    production.

## Règles de travail

1.  Lire `CLAUDE.md` et les documents concernés avant toute
    modification.
2.  Ne jamais modifier une règle validée sans demande explicite.
3.  Ne jamais transformer une proposition ou un point à décider en
    décision validée.
4.  Toute évolution doit mettre à jour les documents concernés.
5.  Les règles de jeu et les calculs de score doivent être testés
    automatiquement.
6.  Ne jamais exposer au client l'association secrète entre un morceau
    et son propriétaire.
7.  Ne pas commencer par une architecture complexe ou distribuée :
    privilégier une application simple, fiable et maintenable.

## Démarrage du développement

La stack est validée (voir `docs/TECH_ARCHITECTURE.md`). Les documents
de spec sont dans `docs/`. Les choix techniques de détail sont tracés
dans `docs/DECISIONS.md`.

Voir la section « Développement local » ci-dessous.

## Développement local

Prérequis : Node.js 22, pnpm (via `corepack enable`), PostgreSQL 17 local.

1.  Installer les dépendances : `pnpm install`
2.  Créer la base : `createdb -U postgres musicover` (ou via pgAdmin).
3.  Copier `.env.example` en `.env` à la racine et renseigner
    `DATABASE_URL` (ex. `postgres://postgres:<mot_de_passe>@localhost:5432/musicover`).
    Le fichier `.env` est ignoré par git : n'y mettre que des valeurs locales.
4.  Appliquer les migrations : `pnpm db:migrate` (le serveur les applique
    aussi au démarrage).
5.  Lancer front + serveur : `pnpm dev`
    -   Front : http://localhost:5173 (accessible depuis un téléphone du
        même réseau via l'IP du PC, port 5173).
    -   API / Socket.IO : http://localhost:3000 (le front y accède via le
        proxy Vite).

Qualité :

-   `pnpm lint` --- ESLint
-   `pnpm typecheck` --- TypeScript sur tous les paquets
-   `pnpm test` --- Vitest (unitaires + intégration). Les tests
    d'intégration utilisent PGlite (PostgreSQL en mémoire) avec les
    migrations réelles : aucune base à préparer.

Après une modification de `apps/server/src/db/schema.ts` : `pnpm db:generate`
crée une nouvelle migration dans `apps/server/drizzle/` (ne jamais modifier
une migration déjà appliquée).

## Structure

-   `apps/web` --- React + Vite + Tailwind (joueurs et MDJ).
-   `apps/server` --- Fastify + Socket.IO + Drizzle (source de vérité).
-   `packages/shared` --- types, schémas Zod, constantes et logique pure.
-   `docs/` --- spécifications, décisions (`DECISIONS.md`), déploiement (`DEPLOIEMENT_VPS.md`, `DEPLOIEMENT.md`), questions
    ouvertes (`OPEN_QUESTIONS.md`, `QUESTIONS_POUR_TIM.md`).

## Production (cible, non déployé)

Un seul service Render : `pnpm install && pnpm build`, puis `pnpm start`
avec `DATABASE_URL` (Neon), `PUBLIC_BASE_URL`, `CORS_ORIGINS` et
`WEB_DIST_DIR=../web/dist` (le serveur sert alors le front).
