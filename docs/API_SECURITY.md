# API et sécurité --- Goodvibes

## 1. Principes de sécurité

-   Le backend est la source de vérité.
-   Le client ne décide jamais du score, du propriétaire d'un morceau,
    du résultat d'un vote ou de l'échéance réelle.
-   Séparer explicitement les DTO publics et les objets internes.
-   Ne jamais sérialiser directement les entités de base de données.
-   Protéger les actions MDJ par autorisation serveur.
-   Ne jamais exposer les secrets Apple ni les jetons de reconnexion.

## 1 bis. Comptes (VALIDÉ (Tim, 30/11/2026))

-   Connexion **Google uniquement** (OpenID Connect, flux code + PKCE côté
    serveur, bibliothèque `arctic`). Aucun mot de passe stocké.
-   Variables `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` ; URI de
    redirection `<PUBLIC_BASE_URL>/api/auth/google/callback`. Sans ces
    variables, le bouton Google est masqué (le mode invité reste).
-   Session de compte : cookie `mc_session` httpOnly, `SameSite=Lax`,
    `Secure` en production ; seul le hash du jeton est stocké. Mutations
    protégées par un jeton CSRF lié à la session (en-tête `x-csrf-token`).
    État OAuth et vérificateur PKCE dans un cookie httpOnly de 10 min,
    l'état est vérifié au retour.
-   Routes : `GET /api/auth/config`, `GET /api/auth/google`,
    `GET /api/auth/google/callback`, `GET|PATCH|DELETE /api/account`,
    `PUT /api/account/photo`, `PUT /api/account/composition`,
    `GET /api/account/photo`, `POST /api/auth/logout`,
    `POST /api/rooms/{code}/players/me/apply-account-profile` (lie aussi le
    joueur au compte pour l'historique), `GET /api/account/stats`,
    `DELETE /api/account/history` (demande de Tim, 01/12/2026),
    `GET /api/account/achievements` et `PUT /api/account/cosmetics`
    (succès et garde-robe, demande de Tim, 01/12/2026),
    `GET /api/account/shop` et `POST /api/account/shop/purchase`
    (boutique, demande de Tim, 01/12/2026).
-   Succès : décidés uniquement par le serveur à partir de l'historique.
    `PUT /api/account/cosmetics` (CSRF, corps strict `{ title, nameEffect,
    banner, frame, podium }`, champ absent = inchangé, `null` pour retirer)
    refuse une clé inconnue (400) ou non possédée (403).
-   Boutique : le client n'envoie que `{ kind, key }` (CSRF, limité à 20
    achats par minute) ; le prix vient du catalogue du serveur. Débit
    conditionnel dans une transaction avec la possession et le journal
    (409 `INSUFFICIENT_FUNDS`, 409 `CONFLICT` si déjà possédé, un double
    clic ne débite qu'une fois). Les gains sont calculés par le serveur à
    partir de ses données de fin de partie (rang, bonnes réponses), une
    seule fois par partie et par succès, plafonnés sur 24 h glissantes.
    Les emotes de boutique sont refusées (`FORBIDDEN`) à qui ne les possède
    pas, contrôle fait côté serveur après l'anti-flood. Rôle Créateur : décidé par le serveur à partir du code ami du compte
    (liste en dur, `creators.ts`), jamais par le client ; les cosmétiques
    cachés ne sont envoyés qu'à leur propriétaire. Le profil d'un ami
    (`GET /api/friends/:userId`, amis acceptés seulement) inclut sa
    collection : cosmétiques possédés et équipés, rien d'autre. Les ROOM ouvertes du compte sont resynchronisées aussitôt. Les
    succès d'une partie sont envoyés dans l'état privé du seul joueur
    concerné (`newAchievements`).
-   Statistiques : calculées côté serveur à partir de l'historique du seul
    compte connecté ; aucun identifiant de compte n'apparaît dans les DTO
    de ROOM.
-   Amis (demande de Tim, 01/12/2026) : `GET /api/friends` (amis,
    demandes, invitations), `POST /api/friends/requests` (`{code}`, limité
    à 20/min ; deux demandes croisées = amis directement),
    `POST /api/friends/requests/:id/accept`, `DELETE
    /api/friends/requests/:id`, `GET /api/friends/:userId` (stats et succès,
    403 si pas amis), `GET /api/friends/:userId/photo`, `DELETE
    /api/friends/:userId`, `DELETE /api/friends/invitations/:id`,
    `POST /api/rooms/:code/invitations` (compte + joueur de la ROOM, ROOM en
    LOBBY, destinataire ami ; 409 s'il est déjà dans la ROOM) et
    `GET /api/rooms/:code/invitations`. Mutations protégées par le jeton
    CSRF. Un ami ne voit jamais l'e-mail ni l'historique détaillé ; la
    présence ne révèle que le code de la ROOM (non fermée). Aucun lien
    joueur ↔ compte n'apparaît dans les DTO de ROOM.
-   Le jeton de reconnexion de ROOM est inchangé (un compte ne remplace
    pas la session de ROOM).
-   Connexion depuis une invitation (demande de Tim, 01/12/2026) :
    `GET /api/auth/google?room=CODE`. Le code est normalisé et validé
    (6 caractères de l'alphabet des ROOM), puis gardé dans le cookie OAuth
    (`état.vérificateur.CODE`). Au retour, succès → `/r/CODE`, échec →
    `/r/CODE?erreur=connexion`. Toute autre valeur est ignorée (retour sur
    `/compte`) : pas de redirection ouverte.

## 2. Authentification temporaire

-   Création de ROOM : le créateur reçoit une session MDJ.
-   Joueur : session temporaire associée à un identifiant stable dans la
    ROOM.
-   Reconnexion : jeton aléatoire suffisamment robuste ; conserver
    uniquement son hash côté serveur.
-   Les pseudos ne sont pas des identifiants.
-   Les pseudos passent par un filtre (insultes, haine, etc.) côté serveur : voir `packages/shared/src/moderation/nicknameBlocklist.ts`.
-   Renouveler/faire expirer les sessions selon une politique définie.
-   Protéger contre la réutilisation d'un code de salle après fermeture.

## 3. API fonctionnelle indicative

Les routes exactes dépendront de la stack.

### ROOM

-   `POST /rooms` --- créer une ROOM et définir les paramètres initiaux.
-   `GET /rooms/{code}` --- rejoindre/récupérer les informations
    publiques.
-   `POST /rooms/{code}/players` --- inscription.
-   `POST /rooms/{code}/reconnect` --- reconnexion.
-   `POST /rooms/{id}/close` --- fermeture contrôlée.

### Joueur

-   `PATCH /players/me` --- modifier pseudo/photo avant verrouillage.
-   `POST /players/me/photo` --- envoyer photo.
-   `PUT /players/me/photo-composition` --- enregistrer accessoires.
-   `POST /players/me/songs` --- ajouter une musique.
-   `DELETE /players/me/songs/{selectionId}` --- supprimer une sélection
    avant lancement.

### MDJ

-   `PATCH /rooms/{id}/settings` --- modifier les paramètres avant
    lancement.
-   `POST /rooms/{id}/start` --- lancer si les préconditions sont
    réunies.
-   `POST /rooms/{id}/pause` --- mettre en pause.
-   `POST /rooms/{id}/resume` --- reprendre.
-   `POST /rooms/{id}/rounds/current/restart` --- relancer la manche.
-   `POST /rooms/{id}/rounds/current/skip` --- passer le morceau.
-   `POST /rooms/{id}/players/{playerId}/exclude` --- exclure.
-   `POST /rooms/{id}/scores/adjust` --- correction tracée.

### Votes

-   `PUT /rooms/{id}/rounds/current/vote` --- enregistrer/modifier le
    choix avant confirmation.
-   `POST /rooms/{id}/rounds/current/vote/confirm` --- confirmer
    définitivement.

Les appels de vote doivent vérifier côté serveur l'état courant, le
délai, l'appartenance à la ROOM et l'absence de confirmation précédente.

## 4. Temps réel

Événements indicatifs : - `room.player_joined` - `room.player_updated` -
`room.selection_progress` - `game.phase_changed` -
`game.listening_started` - `game.listening_status` -
`game.voting_started` - `game.vote_confirmed` (ne pas diffuser le
choix) - `game.reveal_started` - `game.reveal_data` -
`game.score_updated` - `game.paused` - `game.resumed` - `game.finished`

Ne jamais diffuser l'identité du propriétaire ou les votes individuels
avant `game.reveal_data`.

Emotes en direct (01/12/2026, Socket.IO) : `emote.send` (client → serveur,
clé validée par Zod parmi une liste fermée), `emote.shown` (diffusé à la
ROOM : identifiant, joueur, clé), `emote.toggle` (MDJ seulement,
journalisé dans `room_events` sous `emotes.toggled`), `emote.config`
(état activé/coupé, envoyé à la connexion et à chaque changement).
Le serveur applique seul l'anti-flood (seau à jetons par joueur et par
ROOM) et n'accepte une emote que pendant une partie. Rien n'est stocké
en base : état en mémoire, libéré à la fermeture de la ROOM.

## 5. Confidentialité des votes et du propriétaire

-   Les requêtes joueur ne doivent pas permettre d'énumérer les morceaux
    d'un autre joueur avec leur propriétaire.
-   Avant révélation, aucun payload public ne contient
    `owner_player_id`.
-   Les confirmations de vote ne révèlent que le fait qu'un vote a été
    reçu, pas le joueur choisi.
-   Le serveur calcule le résultat à partir des données privées.
-   Le vote leurre du propriétaire est enregistré mais explicitement
    ignoré par le calcul.
-   Tester les réponses HTTP, les événements temps réel, les logs et les
    erreurs pour détecter les fuites.

## 6. Intégration Apple Music

-   Recherche via Apple Music API Catalog.
-   Utiliser un Developer Token signé côté serveur ; ne jamais exposer
    la clé privée.
-   Les tokens publics nécessaires au client doivent être limités à leur
    usage documenté.
-   Ne pas conserver ou redistribuer des assets audio au-delà de ce
    qu'autorisent les conditions Apple.
-   Ne pas télécharger ni réhéberger les extraits.
-   Filtrer les résultats sans aperçu exploitable.
-   Gérer les quotas, erreurs et indisponibilités.
-   Vérifier les conditions de licence, attribution, cache, lecture et
    usage dans un jeu avant toute mise en production.

**Blocage juridique à lever :** le fait que le jeu fasse découvrir des
titres ne garantit pas que l'utilisation d'extraits dans une expérience
de divertissement autonome soit autorisée. Obtenir une confirmation
écrite ou une autorisation adaptée d'Apple / des ayants droit. Ne pas
présenter cette autorisation comme acquise.

## 7. Sécurité applicative

-   Validation de toutes les entrées.
-   Protection XSS et injection.
-   Limitation de débit.
-   Taille maximale des images et validation du type réel de fichier.
-   Noms de fichiers générés côté serveur.
-   Protection CSRF si cookies de session.
-   CORS restrictif.
-   Secrets dans variables d'environnement / gestionnaire de secrets.
-   Logs sans tokens, clés privées ni données personnelles inutiles.
-   HTTPS en production.
-   Tests d'autorisation pour chaque commande MDJ.

## 8. RGPD et vie privée

-   Collecter le minimum de données.
-   Informer clairement les joueurs de l'utilisation temporaire de leur
    photo.
-   Définir une durée de conservation explicite.
-   Prévoir suppression automatique et procédure de suppression
    anticipée.
-   Ne pas utiliser les photos pour entraîner ou enrichir des profils.
-   Définir les responsabilités et la base légale du traitement avant
    diffusion publique.
