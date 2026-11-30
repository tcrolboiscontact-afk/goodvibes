import { sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { PlayerStatus, RoomStatus } from '@musicover/shared';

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
    /** Nombre de musiques à choisir (réglage MDJ + bonus Malicieux). */
    requiredSongCount: integer('required_song_count').notNull().default(0),
    /** Privé : tiré au sort en mode Malicieux. Jamais exposé aux autres joueurs. */
    isMaliciousBonusSelected: boolean('is_malicious_bonus_selected').notNull().default(false),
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

export const schema = { rooms, players, roomEvents, photoAssets, photoCompositionItems, songSelections };
export type RoomRow = typeof rooms.$inferSelect;
export type PlayerRow = typeof players.$inferSelect;
export type SongSelectionRow = typeof songSelections.$inferSelect;
export type CompositionItemRow = typeof photoCompositionItems.$inferSelect;
