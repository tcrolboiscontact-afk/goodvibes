# Modèle de données --- Goodvibes

Ce document décrit les entités logiques. Les types SQL/ORM exacts seront
définis après choix de la stack et de la base.

## 1. Principes

-   Toutes les données de jeu sont rattachées à une ROOM.
-   Comptes facultatifs (VALIDÉ (Tim, 30/11/2026)) : seules les tables `users`,
    `user_profiles`, `user_sessions` et, depuis le 01/12/2026 (demande de
    Tim), `user_games` / `user_game_songs` (historique) et
    `user_achievements` (succès) survivent aux ROOM, ainsi que
    `user_wallets`, `wallet_transactions` et `user_cosmetics` (Disques et
    boutique, migration 0007, demande de Tim du 01/12/2026). Le solde ne
    passe jamais sous zéro (contrainte CHECK) et chaque mouvement a une
    ligne de journal unique par (compte, motif, référence).
    L'historique ne contient que les données du compte lui-même.
-   Les identifiants techniques ne dépendent jamais des pseudos.
-   Les associations morceau-propriétaire sont privées et protégées.
-   La purge de ROOM doit supprimer ou anonymiser les données
    temporaires selon la politique retenue.

## 2. Entités

### Room

Champs indicatifs : - `id` - `join_code` : code court à 6 caractères,
unique pendant sa validité. - `status` - `host_player_id` - `settings` :
paramètres figés au lancement. - `created_at`, `started_at`,
`finished_at`, `expires_at` - `current_round_id` - `version` : contrôle
de concurrence / synchronisation.

### Player

-   `id`
-   `room_id`
-   `nickname`
-   `photo_asset_id`
-   `is_host`
-   `status` : connecté, déconnecté, exclu, parti après lancement.
-   `reconnect_token_hash`
-   `joined_at`, `last_seen_at`
-   `is_malicious_bonus_selected`
-   `required_song_count`
-   `score_total`

Ne pas exposer `reconnect_token_hash` au client.

### User (VALIDÉ (Tim, 30/11/2026))

-   `id`, `google_sub` (unique), `email`, `created_at`, `last_login_at`.

### UserProfile

-   `user_id`, `nickname` (pseudo par défaut), photo par défaut (`photo_data`,
    `photo_mime_type`, `photo_version`), `composition` (accessoires par défaut),
    `equipped_title` et `equipped_name_effect` (garde-robe, migration 0005 ;
    clés du catalogue de `achievements.ts`, débloquées uniquement).
-   Conservé tant que le compte existe ; suppression définitive à la demande
    (cascade). En ROOM, la photo est **copiée** dans `photo_assets` et purgée
    avec la ROOM.

### UserGame (historique, demande de Tim, 01/12/2026)

-   Une ligne par partie terminée et par compte : `user_id`, `room_id`
    (sans clé étrangère, la ROOM est purgée), `started_at`, `finished_at`,
    `mode`, `malicious`, `was_host`, `player_count`, `rounds_played`,
    `score`, `rank`, `correct_guesses`, `guess_opportunities`,
    `songs_brought`, `times_found`, `times_found_possible`, `awards`.
-   Unique sur (`user_id`, `room_id`, `started_at`) : réécrite si le MDJ
    corrige un score après la fin.
-   `UserGameSong` : morceaux apportés (`apple_catalog_song_id`, titre,
    artiste, pochette, `skipped`, `found_count`, `voter_count`).
-   Suppression en cascade avec le compte ; effaçable par l'utilisateur.
-   `players.user_id` (privé, jamais exposé) relie un joueur à son compte
    pendant la vie de la ROOM ; renseigné quand le front applique le profil
    du compte en rejoignant ou créant une ROOM.

### UserAchievement (succès, demande de Tim, 01/12/2026)

-   Clé primaire (`user_id`, `achievement_key`), `unlocked_at`, `room_id`
    (partie qui l'a débloqué, sans clé étrangère ; null si débloqué en
    rattrapage d'un historique antérieur). Migration 0005.
-   Écrit par le serveur dans la transaction de fin de partie (insertion
    idempotente) ; jamais retiré, même si l'historique est effacé.
    Suppression en cascade avec le compte.
-   Le catalogue des succès et des cosmétiques est statique dans le code
    (pas de table), comme les accessoires.
-   Les cosmétiques équipés d'un joueur lié à un compte sont lus en direct
    dans `user_profiles` à chaque état de ROOM et exposés dans le DTO
    joueur (`title`, `nameEffect` : clés seulement, jamais l'identifiant du
    compte).

### Friendship et RoomInvitation (amis, demande de Tim, 01/12/2026)

-   `users.friend_code` : code ami unique de 8 caractères (A-Z, 0-9, affiché
    `ABCD-EFGH`), tiré au hasard à la création du compte (migration 0006,
    rempli pour les comptes existants). Plus simple à taper qu'un UUID ;
    l'identifiant interne reste l'UUID du compte.
-   `users.last_seen_at` : dernière activité du compte (mise à jour au plus
    toutes les 20 s), sert à la présence « en ligne » (90 s).
-   `friendships` : `requester_id`, `addressee_id`, `status` (`PENDING` ou
    `ACCEPTED`), dates. Une seule ligne par paire (index unique sur
    min/max des deux identifiants). Supprimée en cascade avec un compte.
-   `room_invitations` : ROOM, auteur, destinataire, `expires_at` (15 min).
    Une invitation par ROOM et destinataire ; purgée à expiration, à
    l'entrée dans la ROOM et avec la ROOM.

### Mode en ligne (demande de Tim, 02/12/2026)

Voir `docs/EN_LIGNE.md`.

-   `online_tracks` : catalogue du mode en ligne (identifiant Apple, titre,
    artiste, album, pochette, extrait, genre, année, rang Deezer, rareté,
    thèmes, sources, `enabled`). Jamais supprimé.
-   `user_cards` : (compte, morceau) → nombre d'exemplaires, dates de
    découverte. Supprimé en cascade avec le compte.
-   `online_participations` : une ligne par compte et partie en ligne
    (début, bonnes réponses, place). Sert à la limite d'une partie par
    heure. Supprimé en cascade avec le compte.
-   `online_pool_builds` : construction du catalogue en cours ou terminée, avec les sources déjà traitées (reprise après une mise en veille du serveur).
-   `push_subscriptions` : abonnement aux notifications d'un appareil (adresse du service de push, clés, choix « partie disponible » / « invitations »). Supprimé avec le compte.
-   Colonnes ajoutées (0010) : `online_tracks.deezer_artist_id`, `artist_fans`, `artist_picture_url` ; `online_participations.ready_notified_at`.
-   Les parties elles-mêmes vivent en mémoire du serveur (moins de 6 min).

### UserSession

-   `token_hash` (SHA-256 du jeton du cookie), `csrf_token`, `expires_at`
    (30 jours, PROPOSITION). Sessions expirées purgées périodiquement.

### PhotoAsset

-   `id`
-   `room_id`
-   `storage_key`
-   `mime_type`
-   `size_bytes`
-   `created_at`
-   `delete_at`

### Cosmetic

-   `id`
-   `asset_key`
-   `category`
-   `metadata` : position/échelle par défaut, etc.

### PlayerPhotoComposition

-   `id`
-   `player_id`
-   `cosmetic_id`
-   `position_x`, `position_y`
-   `scale`, `rotation`
-   `layer_order`

### SongSelection

-   `id`
-   `room_id`
-   `owner_player_id` --- champ privé.
-   `apple_catalog_song_id`
-   `title`
-   `artist_name`
-   `album_name`
-   `artwork_url`
-   `preview_reference` ou référence autorisée par Apple
-   `preview_duration`
-   `selection_order`
-   `status` : selected, queued, played, skipped, unavailable.
-   `created_at`

L'API publique destinée aux joueurs ne doit jamais renvoyer
`owner_player_id` avant révélation.

### GameRound

-   `id`
-   `room_id`
-   `round_number`
-   `song_selection_id` --- référence privée côté serveur.
-   `owner_player_id` --- privé.
-   `status`
-   `listening_started_at`
-   `listening_deadline_at`
-   `voting_started_at`
-   `voting_deadline_at`
-   `revealed_at`
-   `created_at`

### Vote

-   `id`
-   `round_id`
-   `voter_player_id`
-   `guessed_player_id`
-   `confirmed_at`
-   `is_owner_decoy` --- déterminé côté serveur.
-   contrainte unique : un seul vote par `round_id` et
    `voter_player_id`.

### ScoreEvent

-   `id`
-   `room_id`
-   `round_id`
-   `player_id`
-   `points_delta`
-   `reason`
-   `created_at`
-   `actor_player_id` si correction manuelle du MDJ.

### RoomEvent / AuditLog

-   `id`
-   `room_id`
-   `actor_player_id`
-   `event_type`
-   `payload` filtré des secrets
-   `created_at`

Utiliser un journal d'événements pour actions MDJ sensibles et
corrections.

## 3. Données privées et publiques

### Publiques avant révélation

-   Pseudos et photos.
-   État de la phase.
-   Pochette affichée selon la phase.
-   Classement et scores.
-   État de disponibilité/validation de sélection sans propriétaire.

### Privées

-   Propriétaire de chaque sélection.
-   Jetons de reconnexion.
-   Votes individuels avant révélation.
-   Métadonnées internes et secrets d'API.
-   Toute association morceau/joueur avant révélation.

## 4. Rétention et purge

-   Les photos et identités sont temporaires.
-   Les données de partie restent consultables jusqu'à fermeture de la
    ROOM.
-   Prévoir une période de récupération après fermeture avant
    suppression définitive.
-   Nouvelle partie dans la même ROOM (**VALIDÉ (Tim, 30/11/2026)**) : sélections, manches,
    votes et journal de score de la partie précédente sont supprimés à la
    relance ; joueurs, photos et accessoires sont conservés. Le délai de
    fermeture automatique repart de la dernière activité.
-   Durée exacte de rétention : À DÉCIDER. Comportement par défaut codé
    (PROPOSITION) : fermeture automatique 24 h après la fin de partie ou
    24 h d'inactivité, photos supprimées à la fermeture (ou à la fermeture
    par le MDJ), suppression de toutes les données 24 h après la fermeture
    (tâche périodique toutes les 10 min). Constantes dans
    `packages/shared/src/defaults.ts`.
-   Invitations entre amis : purgées 15 min après leur envoi (tâche
    périodique), ou dès que l'invité entre dans la ROOM.
-   Purge automatique des photos, compositions, sélections, votes,
    événements et données de ROOM.
-   Les sauvegardes doivent respecter une durée de conservation définie
    et documentée.

## 5. Contraintes d'intégrité

-   Une sélection ne peut pas être dupliquée par le même joueur.
-   Le même morceau peut être sélectionné par des joueurs différents.
-   Un vote par joueur par manche.
-   Le vote devient immuable après confirmation.
-   Un joueur exclu avant lancement n'entre pas dans la partie.
-   Un joueur parti après lancement reste dans les calculs et dans la
    liste de participants.
-   Les mises à jour concurrentes doivent être atomiques.
