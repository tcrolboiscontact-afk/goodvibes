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
| 30/11/2026 | Lien de connexion `<base>/r/<CODE>` ; QR code généré côté client (bibliothèque `qrcode`). La base vient de `/api/config` : `PUBLIC_BASE_URL` si défini, sinon l'IPv4 privée de la carte Wi-Fi/Ethernet (cartes VPN, WSL, Hyper-V, VirtualBox, Docker et 169.254.x ignorées). Utilisée quand la page est ouverte en localhost ; l'adresse est aussi affichée en clair. | Un QR code vers localhost ne marche pas sur un téléphone. |
| 30/11/2026 | En production, le serveur Fastify sert aussi le build du front (un seul service Render). | Offre gratuite Render : un seul service, même origine, pas de CORS. |
| 30/11/2026 | Routage front : `react-router`. | Standard, léger. |
| 30/11/2026 | Photo : prise via `<input type="file" accept="image/*" capture="user">` (fonctionne en HTTP sur iOS/Android), recadrage carré et redimensionnement 512×512 JPEG côté client ; le serveur vérifie le type réel (octets magiques JPEG/PNG/WebP) et la taille (≤ 512 Ko). | Pas de HTTPS en dev local ; pas de bibliothèque d'image native côté serveur. |
| 30/11/2026 | Photo servie par `/api/photos/<uuid>` (identifiant aléatoire non devinable transmis seulement aux membres de la ROOM), `nosniff`, plus servie dès que la ROOM est fermée. L'ancienne photo est supprimée au remplacement. | Une balise `<img>` ne peut pas envoyer l'en-tête `Authorization`. |
| 30/11/2026 | Accessoires (« Cosmetic ») : liste statique de 38 emoji dans `packages/shared/src/cosmetics.ts` au lieu d'une table ; seule la composition (position, échelle, rotation, ordre) est en base (`photo_composition_items`). | Aucun fichier à héberger ; bibliothèque remplaçable plus tard par des images. |
| 30/11/2026 | Réglages de partie dans `rooms.settings` (JSON validé par Zod) : musiques par joueur (défaut 3, max technique 30), mode, variante +18, Malicieux, affichage. Modifiables par le MDJ jusqu'au lancement ; Malicieux figé à la fermeture des inscriptions (le tirage a lieu à ce moment). | GAME_RULES §1 et §4. |
| 30/11/2026 | L'état public n'expose que `selectionComplete` (oui/non) par joueur, jamais le nombre de morceaux. | Un nombre révélerait qui a eu le bonus Malicieux. |
| 30/11/2026 | État privé (`player.private`) envoyé sur un canal Socket.IO propre au joueur. | Sélection et bonus Malicieux visibles du seul joueur. |
| 30/11/2026 | Module `apple-music` côté serveur avec un **catalogue simulé** (artistes fictifs, ~1 titre sur 7 sans extrait) tant que les clés Apple ne sont pas disponibles. Le client n'envoie qu'un identifiant ; le serveur relit les métadonnées. | Développer et tester sans clés ; ne jamais faire confiance aux métadonnées client. |
| 30/11/2026 | `pnpm dev:memory` : serveur de démonstration sur PGlite en mémoire (sans PostgreSQL). Développement uniquement ; `pnpm dev` reste sur PostgreSQL. | Essais rapides et tests dans le navigateur. |
| 30/11/2026 | Après inscription, le joueur arrive sur son profil (photo obligatoire) puis la ROOM. | Photo obligatoire dès l'entrée. |
| 30/11/2026 | Catalogue de démonstration : ~550 morceaux réels et connus (francophones et internationaux, toutes époques), métadonnées seulement (titre, artiste, album, année) ; aucun audio, pochette générée localement ; 6 titres volontairement sans extrait. Les morceaux fictifs restent pour les tests. | Tim cherche de vrais artistes ; en attendant Apple Music. |
| 30/11/2026 | Recherche du catalogue simulé : insensible à la casse et aux accents, mots partiels dans le désordre, fautes légères tolérées (Levenshtein 1 dès 4 lettres, 2 dès 8), tri par pertinence (titre/artiste > album, phrase exacte en tête), 25 résultats max. Bandeau « catalogue de démonstration » et exemples de recherche si aucun résultat (pas de suggestions de morceaux). | Demande de Tim ; la recherche Apple réelle remplacera ce module. |
