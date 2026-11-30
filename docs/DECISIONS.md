# Journal des décisions techniques --- Musicover

Choix techniques **réversibles** pris pendant le développement (bibliothèques,
structure, nommage, UI). Les décisions produit restent dans les documents de
spec (`GAME_RULES.md`, `OPEN_QUESTIONS.md`, etc.) avec leur statut.

| Date | Choix | Raison |
|---|---|---|
| 30/11/2026 | Monorepo pnpm : `apps/web`, `apps/server`, `packages/shared`. | Validé par Tim. |
| 30/11/2026 | `packages/shared` consommé directement en TypeScript source (pas d'étape de build) ; le serveur est empaqueté avec tsup pour la production. | Moins d'outillage ; Vite, Vitest et tsx lisent le TS directement. |
| 30/11/2026 | ESM partout, `moduleResolution: Bundler`. | Cohérent avec Vite, tsx et tsup. |
| 30/11/2026 | Tests d'intégration serveur sur PGlite (PostgreSQL compilé en WebAssembly, en mémoire) avec les mêmes migrations Drizzle que la production. | Vrai moteur PostgreSQL, sans service à lancer ; tests rapides et isolés. Le serveur de dev utilise le PostgreSQL local. |
| 30/11/2026 | Code de ROOM : alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sans 0/O/1/I), 6 caractères, tiré avec `crypto.randomInt`. Unicité garantie par un index unique partiel sur les ROOM non fermées, avec réessai en cas de collision. | Demande Tim ; l'index rend l'unicité atomique. |
| 30/11/2026 | Session joueur = `playerId` + jeton de reconnexion (32 octets aléatoires, base64url). Seul le SHA-256 du jeton est stocké. Le client envoie `Authorization: Bearer <playerId>.<token>` en HTTP et les mêmes valeurs dans l'`auth` Socket.IO. | Pas de cookies, donc pas de CSRF ; jeton à haute entropie, un hash rapide suffit ; comparaison en temps constant. |
| 30/11/2026 | Le client conserve la session dans `localStorage`, une entrée par code de ROOM. | Reconnexion après rechargement ou fermeture de l'onglet. |
| 30/11/2026 | Pseudo : 1 à 20 caractères après nettoyage des espaces, sans caractères de contrôle ; unique dans la ROOM sans tenir compte de la casse (hors joueurs exclus). | Éviter deux joueurs indiscernables au moment du vote. Réversible. |
| 30/11/2026 | Temps réel : le serveur diffuse un instantané complet `room.state` (DTO public) à chaque changement de lobby, plutôt que des événements différentiels. | Plus simple et robuste aux reconnexions ; la taille reste faible. |
| 30/11/2026 | Présence : un joueur est « connecté » tant qu'au moins un socket authentifié lui est associé ; le statut est persisté en base (`CONNECTED` / `DISCONNECTED`). | Plusieurs onglets possibles ; état restauré après redémarrage. |
| 30/11/2026 | Limite technique de joueurs par ROOM : variable `MAX_PLAYERS_PER_ROOM` (50 par défaut). | Spec : limite technique configurable. |
| 30/11/2026 | Fermeture des inscriptions : ROOM `LOBBY` → `SELECTION`, réservée au MDJ, minimum 3 joueurs non exclus, tracée dans `room_events`. | Spec GAME_DESIGN §2 et GAME_RULES §7. |
| 30/11/2026 | Lien de connexion `<PUBLIC_WEB_URL>/r/<CODE>` ; QR code généré côté client (bibliothèque `qrcode`). | Pas d'image à stocker ni à servir. |
| 30/11/2026 | En production, le serveur Fastify sert aussi le build du front (un seul service Render). | Offre gratuite Render : un seul service, même origine, pas de CORS. |
| 30/11/2026 | Routage front : `react-router`. | Standard, léger. |
