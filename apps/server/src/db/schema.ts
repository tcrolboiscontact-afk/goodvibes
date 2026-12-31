import { getTableColumns, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { AvatarConfig, LegacyAvatarConfig, PictureMode, PlayerStatus, RoomStatus } from '@musicover/shared';

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => 'bytea',
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

export const SONG_STATUSES = ['selected', 'queued', 'played', 'skipped', 'unavailable'] as const;
export type SongStatus = (typeof SONG_STATUSES)[number];

export const rooms = pgTable(
  'rooms',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    joinCode: varchar('join_code', { length: 6 }).notNull(),
    status: text('status').$type<RoomStatus>().notNull().default('LOBBY'),
    /** Pas de clé étrangère (référence circulaire avec players) : cohérence gérée par le service. */
    hostPlayerId: uuid('host_player_id'),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
    version: integer('version').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    /** Numéro de la manche en cours (1..N), 0 avant le lancement. */
    currentRoundNumber: integer('current_round_number').notNull().default(0),
    /** Échéance serveur de la phase en cours (écoute, vote, révélation, transition). */
    phaseDeadlineAt: timestamp('phase_deadline_at', { withTimezone: true }),
    /** Pause : phase interrompue et temps restant figé. */
    pausedPhase: text('paused_phase').$type<RoomStatus>(),
    pausedRemainingMs: integer('paused_remaining_ms'),
  },
  (t) => [
    // Code unique parmi les ROOM non fermées : un code peut être réutilisé après fermeture.
    uniqueIndex('rooms_active_join_code_uq').on(t.joinCode).where(sql`${t.status} <> 'CLOSED'`),
  ],
);

export const players = pgTable(
  'players',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    nickname: varchar('nickname', { length: 20 }).notNull(),
    /** Clé normalisée du pseudo (unicité insensible à la casse). */
    nicknameKey: varchar('nickname_key', { length: 80 }).notNull(),
    isHost: boolean('is_host').notNull().default(false),
    status: text('status').$type<PlayerStatus>().notNull().default('DISCONNECTED'),
    /** SHA-256 hexadécimal du jeton de reconnexion. Jamais exposé. */
    reconnectTokenHash: varchar('reconnect_token_hash', { length: 64 }).notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    photoAssetId: uuid('photo_asset_id'),
    /**
     * Avatar affiché à la place de la photo (demande de Tim, 02/12/2026) : code de l'avatar du
     * compte lié, copié à l'entrée dans la ROOM. Sans photo ni compte : avatar tiré de l'identifiant.
     */
    avatarCode: varchar('avatar_code', { length: 200 }),
    /** Nombre de musiques à choisir (réglage MDJ + bonus Malicieux). */
    requiredSongCount: integer('required_song_count').notNull().default(0),
    /** Privé : tiré au sort en mode Malicieux. Jamais exposé aux autres joueurs. */
    isMaliciousBonusSelected: boolean('is_malicious_bonus_selected').notNull().default(false),
    /** Total des points (somme des score_events), maintenu atomiquement. */
    scoreTotal: integer('score_total').notNull().default(0),
    /**
     * PRIVÉ : compte Google lié (joueur connecté), pour enregistrer son historique en fin de partie.
     * Jamais exposé dans les DTO ; supprimé avec la ROOM.
     */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('players_room_idx').on(t.roomId),
    uniqueIndex('players_room_nickname_uq').on(t.roomId, t.nicknameKey).where(sql`${t.status} <> 'EXCLUDED'`),
  ],
);

/** Journal des actions sensibles (commandes MDJ, corrections). Pas de secrets dans payload. */
export const roomEvents = pgTable(
  'room_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    actorPlayerId: uuid('actor_player_id'),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('room_events_room_idx').on(t.roomId)],
);

/** Photo stockée en base (décision validée). Supprimée selon la politique de rétention. */
export const photoAssets = pgTable(
  'photo_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    mimeType: varchar('mime_type', { length: 32 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    data: bytea('data').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deleteAt: timestamp('delete_at', { withTimezone: true }),
  },
  (t) => [index('photo_assets_room_idx').on(t.roomId)],
);

/** Accessoires placés sur la photo d'un joueur (PlayerPhotoComposition). */
export const photoCompositionItems = pgTable(
  'photo_composition_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    cosmeticKey: varchar('cosmetic_key', { length: 32 }).notNull(),
    positionX: real('position_x').notNull(),
    positionY: real('position_y').notNull(),
    scale: real('scale').notNull(),
    rotation: real('rotation').notNull(),
    layerOrder: integer('layer_order').notNull(),
  },
  (t) => [index('photo_composition_items_player_idx').on(t.playerId)],
);

/** Sélection musicale. owner_player_id est PRIVÉ : jamais exposé avant révélation. */
export const songSelections = pgTable(
  'song_selections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    ownerPlayerId: uuid('owner_player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    appleCatalogSongId: varchar('apple_catalog_song_id', { length: 64 }).notNull(),
    title: text('title').notNull(),
    artistName: text('artist_name').notNull(),
    albumName: text('album_name').notNull(),
    artworkUrl: text('artwork_url'),
    previewDurationMs: integer('preview_duration_ms'),
    selectionOrder: integer('selection_order').notNull(),
    status: text('status').$type<SongStatus>().notNull().default('selected'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('song_selections_room_idx').on(t.roomId),
    // Interdit le doublon dans la sélection d'un même joueur (autorisé entre joueurs).
    uniqueIndex('song_selections_owner_song_uq').on(t.ownerPlayerId, t.appleCatalogSongId),
  ],
);

export const ROUND_STATUSES = ['pending', 'playing', 'voting', 'revealed', 'skipped'] as const;
export type RoundStatus = (typeof ROUND_STATUSES)[number];

/** Manche : une par sélection, ordre fixé au lancement (file de lecture). */
export const gameRounds = pgTable(
  'game_rounds',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    roundNumber: integer('round_number').notNull(),
    songSelectionId: uuid('song_selection_id')
      .notNull()
      .references(() => songSelections.id, { onDelete: 'cascade' }),
    /** PRIVÉ : jamais exposé avant la révélation. */
    ownerPlayerId: uuid('owner_player_id').notNull(),
    status: text('status').$type<RoundStatus>().notNull().default('pending'),
    playbackStartedAt: timestamp('playback_started_at', { withTimezone: true }),
    listeningStartedAt: timestamp('listening_started_at', { withTimezone: true }),
    votingStartedAt: timestamp('voting_started_at', { withTimezone: true }),
    votingDeadlineAt: timestamp('voting_deadline_at', { withTimezone: true }),
    revealedAt: timestamp('revealed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('game_rounds_room_number_uq').on(t.roomId, t.roundNumber)],
);

/** Vote : un par joueur et par manche. Modifiable tant que non confirmé. */
export const votes = pgTable(
  'votes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roundId: uuid('round_id')
      .notNull()
      .references(() => gameRounds.id, { onDelete: 'cascade' }),
    voterPlayerId: uuid('voter_player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    guessedPlayerId: uuid('guessed_player_id').notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    /** Déterminé côté serveur : vote du propriétaire, ignoré par le calcul. */
    isOwnerDecoy: boolean('is_owner_decoy').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('votes_round_voter_uq').on(t.roundId, t.voterPlayerId)],
);

/** Journal des points (calculs automatiques et corrections MDJ). */
export const scoreEvents = pgTable(
  'score_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    roundId: uuid('round_id').references(() => gameRounds.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    pointsDelta: integer('points_delta').notNull(),
    reason: text('reason').notNull(),
    actorPlayerId: uuid('actor_player_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('score_events_room_idx').on(t.roomId)],
);

/**
 * Comptes (VALIDÉ par Tim le 30/11/2026) : connexion Google uniquement, aucun mot de passe.
 * Historique des parties et statistiques par compte : demandé par Tim le 01/12/2026 (user_games).
 */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Identifiant Google stable (claim « sub »). Null : compte sans Google (identifiant + mot de passe). */
  googleSub: varchar('google_sub', { length: 255 }).unique(),
  email: varchar('email', { length: 320 }),
  /**
   * Connexion sans Google (demande de Tim, 02/12/2026) : identifiant tel que choisi et sa forme
   * normalisée (minuscules) pour l'unicité. Null : pas de mot de passe sur ce compte.
   */
  username: varchar('username', { length: 20 }),
  usernameKey: varchar('username_key', { length: 20 }).unique(),
  /** Hash scrypt du mot de passe (sel inclus, voir security/passwords.ts). Jamais le mot de passe. */
  passwordHash: text('password_hash'),
  /** Anti-devinette : échecs de connexion consécutifs et blocage temporaire. */
  failedLogins: integer('failed_logins').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }).notNull().defaultNow(),
  /** Code ami unique (8 caractères), partagé pour s'ajouter en ami (demande de Tim, 01/12/2026). */
  friendCode: varchar('friend_code', { length: 12 }).notNull().unique(),
  /** Dernière activité (présence « en ligne » vue par les amis). */
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
});

/** Profil par défaut du compte : prérempli en rejoignant une ROOM, modifiable à tout moment. */
export const userProfiles = pgTable('user_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  nickname: varchar('nickname', { length: 20 }).notNull(),
  photoMimeType: varchar('photo_mime_type', { length: 32 }),
  photoData: bytea('photo_data'),
  photoVersion: integer('photo_version').notNull().default(0),
  composition: jsonb('composition').$type<Array<{ key: string; x: number; y: number; scale: number; rotation: number }>>().notNull().default([]),
  /** Garde-robe : titre et effet de pseudo équipés (clés de achievements.ts, débloqués uniquement). */
  equippedTitle: varchar('equipped_title', { length: 40 }),
  equippedNameEffect: varchar('equipped_name_effect', { length: 40 }),
  /** Boutique : bannière, contour de photo et animation de podium équipés (clés de shop/catalog.ts). */
  equippedBanner: varchar('equipped_banner', { length: 40 }),
  equippedFrame: varchar('equipped_frame', { length: 40 }),
  equippedPodium: varchar('equipped_podium', { length: 40 }),
  /**
   * Musique de victoire (demande de Tim, 02/12/2026) : une carte possédée du mode en ligne, jouée
   * quand le joueur gagne (podium en ligne, champion entre amis). Revérifiée à chaque usage.
   */
  victoryTrackId: varchar('victory_track_id', { length: 40 }),
  /**
   * Statut VIP (demande de Tim, 02/12/2026) : actif si `vip_since` est renseigné et `vip_until`
   * vide ou à venir. Source : 'admin' (donné par un administrateur) ou 'stripe' (abonnement, plus tard).
   */
  vipSince: timestamp('vip_since', { withTimezone: true }),
  vipUntil: timestamp('vip_until', { withTimezone: true }),
  vipSource: varchar('vip_source', { length: 10 }).$type<'admin' | 'stripe'>(),
  /**
   * Avatar en couches (demande de Tim, 02/12/2026) : pièces choisies (clés de avatar/catalog.ts),
   * null = avatar par défaut. `picture` : image montrée aux autres (photo ou avatar ; l'avatar
   * remplace toujours une photo absente).
   */
  // Ancien format SVG (avant le 03/12/2026) converti à la lecture (readAvatar).
  avatar: jsonb('avatar').$type<AvatarConfig | LegacyAvatarConfig>(),
  picture: varchar('picture', { length: 10 }).$type<PictureMode>().notNull().default('photo'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Profil sans l'image : à utiliser partout sauf pour envoyer la photo. Lire `photo_data` à chaque
 * requête (session, présence toutes les 30 s, liste d'amis) a épuisé le quota de la base (31/12/2026).
 */
const { photoData, ...profileWithoutPhoto } = getTableColumns(userProfiles);
export const profileColumns = {
  ...profileWithoutPhoto,
  hasPhoto: sql<boolean>`${photoData} is not null`.as('has_photo'),
};
export type ProfileRow = Omit<typeof userProfiles.$inferSelect, 'photoData'> & { hasPhoto: boolean };

/** Journal des commandes d'administration (VIP donné ou retiré), jamais purgé automatiquement. */
export const adminActions = pgTable(
  'admin_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    adminUserId: uuid('admin_user_id').references(() => users.id, { onDelete: 'set null' }),
    targetUserId: uuid('target_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 20 }).notNull(),
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('admin_actions_target_idx').on(t.targetUserId)],
);

/**
 * Avantages VIP utilisés (demande de Tim, 02/12/2026) : partie bonus du jour (toutes les 24 h),
 * partie au style choisi (1 par jour, heure de Paris), carte offerte (1 par mois). `period` rend
 * l'usage unique par jour ou par mois ; vide pour la partie bonus (délai glissant de 24 h).
 */
export const vipPerkUses = pgTable(
  'vip_perk_uses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    perk: varchar('perk', { length: 20 }).$type<'daily_game' | 'style_game' | 'monthly_card'>().notNull(),
    period: varchar('period', { length: 20 }),
    ref: varchar('ref', { length: 140 }),
    usedAt: timestamp('used_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('vip_perk_uses_period_uq').on(t.userId, t.perk, t.period), index('vip_perk_uses_user_idx').on(t.userId, t.perk, t.usedAt)],
);

/** Sessions de compte (cookie httpOnly). Seul le hash du jeton est stocké. */
export const userSessions = pgTable(
  'user_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    csrfToken: varchar('csrf_token', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('user_sessions_user_idx').on(t.userId)],
);

/**
 * Historique d'un compte : une ligne par partie terminée à laquelle le compte a participé
 * (demande de Tim, 01/12/2026). Instantané calculé côté serveur en fin de partie, conservé tant
 * que le compte existe (suppression en cascade). Aucune donnée sur les autres joueurs.
 */
export const userGames = pgTable(
  'user_games',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Pas de clé étrangère : la ROOM est purgée, l'historique reste. */
    roomId: uuid('room_id').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }).notNull(),
    mode: text('mode').notNull(),
    malicious: boolean('malicious').notNull(),
    wasHost: boolean('was_host').notNull(),
    playerCount: integer('player_count').notNull(),
    roundsPlayed: integer('rounds_played').notNull(),
    score: integer('score').notNull(),
    rank: integer('rank').notNull(),
    correctGuesses: integer('correct_guesses').notNull(),
    guessOpportunities: integer('guess_opportunities').notNull(),
    songsBrought: integer('songs_brought').notNull(),
    /** Votes des autres ayant trouvé ce joueur sur ses morceaux / votes possibles. */
    timesFound: integer('times_found').notNull(),
    timesFoundPossible: integer('times_found_possible').notNull(),
    /** Titres de fin de partie remportés (detective, camouflage…). */
    awards: jsonb('awards').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('user_games_user_idx').on(t.userId, t.finishedAt),
    uniqueIndex('user_games_user_room_game_uq').on(t.userId, t.roomId, t.startedAt),
  ],
);

/** Morceaux apportés par le compte dans une partie de son historique. */
export const userGameSongs = pgTable(
  'user_game_songs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userGameId: uuid('user_game_id')
      .notNull()
      .references(() => userGames.id, { onDelete: 'cascade' }),
    appleCatalogSongId: varchar('apple_catalog_song_id', { length: 64 }).notNull(),
    title: text('title').notNull(),
    artistName: text('artist_name').notNull(),
    artworkUrl: text('artwork_url'),
    skipped: boolean('skipped').notNull(),
    /** Votes des autres joueurs ayant trouvé le propriétaire / votes possibles. */
    foundCount: integer('found_count').notNull(),
    voterCount: integer('voter_count').notNull(),
  },
  (t) => [index('user_game_songs_game_idx').on(t.userGameId)],
);

/**
 * Succès débloqués par un compte (demande de Tim, 01/12/2026). Calculés côté serveur à partir de
 * l'historique ; un succès débloqué reste acquis, même si l'historique est effacé.
 */
export const userAchievements = pgTable(
  'user_achievements',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    achievementKey: varchar('achievement_key', { length: 40 }).notNull(),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
    /** Partie qui l'a débloqué (annonce en fin de partie), null s'il vient d'un rattrapage. */
    roomId: uuid('room_id'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievementKey] })],
);

/**
 * Porte-monnaie (demande de Tim, 01/12/2026) : Disques dorés et Disques de diamant. Le serveur seul
 * le modifie, toujours dans la même transaction qu'une ligne de wallet_transactions.
 */
export const userWallets = pgTable(
  'user_wallets',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    gold: integer('gold').notNull().default(0),
    diamond: integer('diamond').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('user_wallets_gold_check', sql`${t.gold} >= 0`), check('user_wallets_diamond_check', sql`${t.diamond} >= 0`)],
);

/**
 * Journal des mouvements (gains et achats). L'unicité (compte, motif, référence) rend chaque gain
 * idempotent : une partie ou un succès ne rapporte qu'une fois, même rejoué.
 */
export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 'game' | 'achievement' | 'purchase' */
    reason: varchar('reason', { length: 20 }).notNull(),
    /** Partie (roomId:début), clé de succès ou cosmétique acheté (kind:key). */
    ref: varchar('ref', { length: 120 }).notNull(),
    gold: integer('gold').notNull().default(0),
    diamond: integer('diamond').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('wallet_transactions_unique_idx').on(t.userId, t.reason, t.ref),
    index('wallet_transactions_user_idx').on(t.userId, t.createdAt),
  ],
);

/** Cosmétiques achetés en boutique (ceux des succès se déduisent de user_achievements). */
export const userCosmetics = pgTable(
  'user_cosmetics',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 20 }).notNull(),
    key: varchar('key', { length: 40 }).notNull(),
    acquiredAt: timestamp('acquired_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.key] })],
);

/**
 * Amitiés (demande de Tim, 01/12/2026) : une demande (PENDING) devient une amitié (ACCEPTED)
 * quand le destinataire l'accepte. Une seule ligne par paire, dans un sens ou dans l'autre.
 */
export const friendships = pgTable(
  'friendships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addresseeId: uuid('addressee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 10 }).$type<'PENDING' | 'ACCEPTED'>().notNull().default('PENDING'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('friendships_pair_uq').on(sql`least(${t.requesterId}, ${t.addresseeId})`, sql`greatest(${t.requesterId}, ${t.addresseeId})`),
    index('friendships_addressee_idx').on(t.addresseeId),
  ],
);

/** Invitation d'un ami dans une ROOM : supprimée avec la ROOM, expire après quelques minutes. */
export const roomInvitations = pgTable(
  'room_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    fromUserId: uuid('from_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex('room_invitations_room_to_uq').on(t.roomId, t.toUserId), index('room_invitations_to_idx').on(t.toUserId)],
);

/**
 * Catalogue du mode en ligne (demande de Tim, 02/12/2026) : morceaux les plus écoutés (charts
 * Apple, recherches iTunes), popularité Deezer pour la rareté. Rempli par online/poolBuilder.ts.
 */
export const onlineTracks = pgTable(
  'online_tracks',
  {
    /** Identifiant du morceau Apple (ou « demo-… » en démonstration). */
    id: varchar('id', { length: 40 }).primaryKey(),
    title: text('title').notNull(),
    artist: text('artist').notNull(),
    artistId: varchar('artist_id', { length: 40 }),
    album: text('album'),
    albumId: varchar('album_id', { length: 40 }),
    artworkUrl: text('artwork_url'),
    previewUrl: text('preview_url'),
    appleMusicUrl: text('apple_music_url'),
    genre: varchar('genre', { length: 80 }),
    releaseYear: integer('release_year'),
    /** Rang Deezer : null = pas encore noté (ou échec, à refaire), -1 = introuvable sur Deezer. */
    deezerRank: integer('deezer_rank'),
    deezerArtistId: varchar('deezer_artist_id', { length: 20 }),
    /** Fans Deezer de l'artiste (bonus « artiste reconnu »), null si inconnu. */
    artistFans: integer('artist_fans'),
    artistPictureUrl: text('artist_picture_url'),
    rarity: varchar('rarity', { length: 12 }).notNull().default('faceb'),
    /** Thèmes (collections thématiques), ex. « minecraft ». */
    themes: jsonb('themes').$type<string[]>().notNull().default([]),
    /** Sources qui ont ajouté le morceau (chart:fr, artist:…, theme:…). */
    sources: jsonb('sources').$type<string[]>().notNull().default([]),
    enabled: boolean('enabled').notNull().default(true),
    /**
     * Extrait disparu chez Apple (404) : le morceau n'est plus tiré mais reste dans les
     * collections (cartes déjà gagnées). Remis à null si un nouvel extrait est trouvé.
     */
    previewDeadAt: timestamp('preview_dead_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('online_tracks_rarity_idx').on(t.rarity), index('online_tracks_artist_idx').on(t.artistId)],
);

/**
 * Constructions du catalogue en ligne : permet de reprendre une construction interrompue (serveur
 * endormi) sans refaire les sources déjà traitées.
 */
export const onlinePoolBuilds = pgTable('online_pool_builds', {
  id: uuid('id').primaryKey().defaultRandom(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  doneSources: jsonb('done_sources').$type<string[]>().notNull().default([]),
});

/** Cartes possédées : un morceau trouvé en ligne, avec le nombre d'exemplaires (doublons gardés). */
export const userCards = pgTable(
  'user_cards',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    trackId: varchar('track_id', { length: 40 })
      .notNull()
      .references(() => onlineTracks.id, { onDelete: 'cascade' }),
    count: integer('count').notNull().default(1),
    firstFoundAt: timestamp('first_found_at', { withTimezone: true }).notNull().defaultNow(),
    lastFoundAt: timestamp('last_found_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.trackId] })],
);

/** Participations aux parties en ligne : sert à la limite d'une partie par heure. */
export const onlineParticipations = pgTable(
  'online_participations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    gameId: uuid('game_id').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    correct: integer('correct').notNull().default(0),
    rank: integer('rank'),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    /** Notification « partie en ligne de nouveau disponible » envoyée (une fois par partie). */
    readyNotifiedAt: timestamp('ready_notified_at', { withTimezone: true }),
  },
  (t) => [
    index('online_participations_user_idx').on(t.userId, t.startedAt),
    uniqueIndex('online_participations_game_user_uq').on(t.gameId, t.userId),
  ],
);

/**
 * Abonnements aux notifications (Web Push, demande de Tim, 02/12/2026) : un par appareil, choisi
 * par le joueur dans Mon compte. Supprimés avec le compte, ou quand le navigateur les révoque.
 */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: varchar('p256dh', { length: 200 }).notNull(),
    auth: varchar('auth', { length: 100 }).notNull(),
    onlineReady: boolean('online_ready').notNull().default(true),
    friendInvites: boolean('friend_invites').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('push_subscriptions_endpoint_uq').on(t.endpoint), index('push_subscriptions_user_idx').on(t.userId)],
);

/**
 * « Ma salle » (demande de Tim, 02/12/2026) : décor installé, cartes posées sur les emplacements
 * muraux et son d'ambiance. Tout est revérifié à la lecture (possession, statut VIP).
 */
export const userLounges = pgTable('user_lounges', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  decor: varchar('decor', { length: 40 }).notNull().default('bedroom'),
  cards: jsonb('cards').$type<Array<{ slot: string; trackId: string }>>().notNull().default([]),
  ambientTrackId: varchar('ambient_track_id', { length: 40 }),
  /** Meubles posés (étape 4, places au sol étendues le 03/12/2026) : place → clé de meuble. */
  furniture: jsonb('furniture').$type<Partial<Record<string, string | null>>>().notNull().default({}),
  /** Étagère à trophées (03/12/2026) : place t1 à t7 → clé de succès obtenu. */
  trophies: jsonb('trophies').$type<Array<{ slot: string; achievement: string }>>().notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** « J'aime » laissés par les amis sur une salle (un par visiteur). */
export const loungeLikes = pgTable(
  'lounge_likes',
  {
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    likerId: uuid('liker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.ownerId, t.likerId] }), index('lounge_likes_liker_idx').on(t.likerId)],
);

/**
 * Coffres (demande de Tim, 02/12/2026) : un par partie gagnée (unique par compte et partie).
 * Le contenu est tiré à l'ouverture, côté serveur, puis gardé pour l'historique.
 */
export const userChests = pgTable(
  'user_chests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 'online_win' | 'online_solo' */
    source: varchar('source', { length: 20 }).notNull(),
    /** Partie qui l'a donné. */
    ref: varchar('ref', { length: 120 }).notNull(),
    earnedAt: timestamp('earned_at', { withTimezone: true }).notNull().defaultNow(),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    /** Contenu révélé (ChestLoot). */
    loot: jsonb('loot'),
  },
  (t) => [uniqueIndex('user_chests_user_ref_idx').on(t.userId, t.ref), index('user_chests_user_opened_idx').on(t.userId, t.openedAt)],
);

export const schema = {
  rooms,
  players,
  roomEvents,
  photoAssets,
  photoCompositionItems,
  songSelections,
  gameRounds,
  votes,
  scoreEvents,
  users,
  userProfiles,
  userSessions,
  userGames,
  userGameSongs,
  userAchievements,
  userWallets,
  walletTransactions,
  userCosmetics,
  friendships,
  roomInvitations,
  onlineTracks,
  userCards,
  onlineParticipations,
  onlinePoolBuilds,
  pushSubscriptions,
  adminActions,
  vipPerkUses,
  userLounges,
  loungeLikes,
  userChests,
};
export type UserRow = typeof users.$inferSelect;
export type FriendshipRow = typeof friendships.$inferSelect;
export type UserGameRow = typeof userGames.$inferSelect;
export type UserGameSongRow = typeof userGameSongs.$inferSelect;
export type UserProfileRow = typeof userProfiles.$inferSelect;
export type GameRoundRow = typeof gameRounds.$inferSelect;
export type VoteRow = typeof votes.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
export type PlayerRow = typeof players.$inferSelect;
export type SongSelectionRow = typeof songSelections.$inferSelect;
export type CompositionItemRow = typeof photoCompositionItems.$inferSelect;
export type OnlineTrackRow = typeof onlineTracks.$inferSelect;
