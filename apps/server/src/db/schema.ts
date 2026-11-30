import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import type { PlayerStatus, RoomStatus } from '@musicover/shared';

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

export const schema = { rooms, players, roomEvents };
export type RoomRow = typeof rooms.$inferSelect;
export type PlayerRow = typeof players.$inferSelect;
