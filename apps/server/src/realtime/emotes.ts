import {
  EMOTE_PLAYER_LIMIT,
  EMOTE_ROOM_LIMIT,
  emoteSendSchema,
  emotesAllowedIn,
  emoteToggleSchema,
  cosmeticId,
  fullBucket,
  isBaseEmote,
  rewardIds,
  SHOP_EMOTES,
  takeToken,
  type AckResponse,
  type EmoteAck,
  type RoomStatus,
  type TokenBucket,
} from '@musicover/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import { randomUUID } from 'node:crypto';
import { players, roomEvents, rooms, userAchievements, userCosmetics } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { roomChannel, type SocketServer } from './socketServer.js';
import { isCreator } from '../accounts/creators.js';
import { isVip } from '../accounts/vip.js';

/**
 * Emotes en direct (demande de Tim, 01/12/2026).
 * Éphémères : tout l'état vit en mémoire (débit et coupure MDJ), rien n'est écrit en base
 * sauf le journal des commandes MDJ. Un redémarrage du serveur réactive les emotes.
 */
interface RoomEmoteState {
  enabled: boolean;
  roomBucket: TokenBucket;
  playerBuckets: Map<string, TokenBucket>;
  /** Emotes de boutique possédées par joueur (cache court, relu après OWNED_TTL_MS). */
  owned: Map<string, { keys: Set<string>; at: number }>;
}

/** Durée du cache des emotes possédées : un achat en cours de partie est pris en compte vite. */
const OWNED_TTL_MS = 30_000;

export interface EmoteDeps {
  db: Db;
  sockets: SocketServer;
  log: FastifyBaseLogger;
  now?: () => Date;
}

/** Emotes de boutique possédées par un compte (achetées, débloquées par succès ; toutes pour un créateur). */
export async function ownedEmoteKeys(db: Db, userId: string): Promise<Set<string>> {
  const keys = new Set<string>();
  if (await isCreator(db, userId)) {
    for (const e of SHOP_EMOTES) keys.add(e.key);
    return keys;
  }
  const [bought, unlocked] = await Promise.all([
    db.select({ key: userCosmetics.key }).from(userCosmetics).where(and(eq(userCosmetics.userId, userId), eq(userCosmetics.kind, 'emote'))),
    db.select({ key: userAchievements.achievementKey }).from(userAchievements).where(eq(userAchievements.userId, userId)),
  ]);
  for (const b of bought) keys.add(b.key);
  // Emote exclusive VIP (tant que le statut est actif).
  if (await isVip(db, userId)) for (const e of SHOP_EMOTES) if (e.vip) keys.add(e.key);
  const prefix = cosmeticId('emote', '');
  for (const id of rewardIds(unlocked.map((u) => u.key))) if (id.startsWith(prefix)) keys.add(id.slice(prefix.length));
  return keys;
}

export function attachEmotes({ db, sockets, log, now = () => new Date() }: EmoteDeps) {
  const state = new Map<string, RoomEmoteState>();
  const ms = () => now().getTime();

  function roomState(roomId: string): RoomEmoteState {
    let s = state.get(roomId);
    if (!s) {
      s = { enabled: true, roomBucket: fullBucket(EMOTE_ROOM_LIMIT, ms()), playerBuckets: new Map(), owned: new Map() };
      state.set(roomId, s);
    }
    return s;
  }

  async function loadRoom(roomId: string): Promise<{ status: RoomStatus; hostPlayerId: string | null } | null> {
    const [room] = await db
      .select({ status: rooms.status, hostPlayerId: rooms.hostPlayerId })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);
    return room ? { status: room.status as RoomStatus, hostPlayerId: room.hostPlayerId } : null;
  }

  /** Emotes de boutique du compte lié au joueur (aucune pour un invité). */
  async function ownedEmotes(s: RoomEmoteState, roomId: string, playerId: string): Promise<Set<string>> {
    const cached = s.owned.get(playerId);
    if (cached && ms() - cached.at < OWNED_TTL_MS) return cached.keys;
    const [p] = await db
      .select({ userId: players.userId })
      .from(players)
      .where(and(eq(players.id, playerId), eq(players.roomId, roomId)))
      .limit(1);
    const keys = p?.userId ? await ownedEmoteKeys(db, p.userId) : new Set<string>();
    s.owned.set(playerId, { keys, at: ms() });
    return keys;
  }

  /** Vérifications dans l'ordre le moins coûteux : format, coupure, débit, puis base. */
  async function send(roomId: string, playerId: string, payload: unknown): Promise<EmoteAck> {
    const parsed = emoteSendSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, error: 'VALIDATION', message: 'Emote inconnue.' };
    const s = roomState(roomId);
    if (!s.enabled) return { ok: false, error: 'EMOTES_DISABLED', message: 'Le MDJ a coupé les emotes.' };

    const t = ms();
    const player = takeToken(s.playerBuckets.get(playerId) ?? fullBucket(EMOTE_PLAYER_LIMIT, t), EMOTE_PLAYER_LIMIT, t);
    if (!player.ok) {
      s.playerBuckets.set(playerId, player.bucket);
      return { ok: false, error: 'RATE_LIMITED', message: 'Doucement ! Attends un instant.', retryAfterMs: player.retryAfterMs };
    }
    const room = takeToken(s.roomBucket, EMOTE_ROOM_LIMIT, t);
    if (!room.ok) {
      // Le jeton du joueur n'est pas consommé : le refus vient de l'affluence, pas de lui.
      s.roomBucket = room.bucket;
      return { ok: false, error: 'RATE_LIMITED', message: 'Trop d’emotes en même temps, réessaie.', retryAfterMs: room.retryAfterMs };
    }

    // Le jeton du joueur est consommé dès ici : une tentative hors partie compte aussi (protège la base).
    s.playerBuckets.set(playerId, player.bucket);
    const current = await loadRoom(roomId);
    if (!current || !emotesAllowedIn(current.status)) {
      return { ok: false, error: 'INVALID_STATE', message: 'Les emotes sont disponibles pendant la partie.' };
    }
    if (!isBaseEmote(parsed.data.emote) && !(await ownedEmotes(s, roomId, playerId)).has(parsed.data.emote)) {
      return { ok: false, error: 'FORBIDDEN', message: 'Cette emote n’est pas à toi.' };
    }
    s.roomBucket = room.bucket;
    sockets.io.to(roomChannel(roomId)).emit('emote.shown', { id: randomUUID(), playerId, emote: parsed.data.emote });
    return { ok: true };
  }

  /** Commande MDJ : autorisée côté serveur et journalisée. */
  async function toggle(roomId: string, playerId: string, payload: unknown): Promise<AckResponse> {
    const parsed = emoteToggleSchema.safeParse(payload);
    if (!parsed.success) return { ok: false, error: 'VALIDATION', message: 'Requête invalide.' };
    const room = await loadRoom(roomId);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND', message: 'ROOM introuvable.' };
    if (room.hostPlayerId !== playerId) return { ok: false, error: 'FORBIDDEN', message: 'Réservé au MDJ.' };
    const s = roomState(roomId);
    if (s.enabled !== parsed.data.enabled) {
      s.enabled = parsed.data.enabled;
      await db.insert(roomEvents).values({
        roomId,
        actorPlayerId: playerId,
        eventType: 'emotes.toggled',
        payload: { enabled: s.enabled },
      });
      sockets.io.to(roomChannel(roomId)).emit('emote.config', { enabled: s.enabled });
    }
    return { ok: true };
  }

  sockets.onConnection((socket) => {
    const { roomId, playerId } = socket.data;
    socket.emit('emote.config', { enabled: state.get(roomId)?.enabled ?? true });

    const guard = <T extends AckResponse | EmoteAck>(run: () => Promise<T>, ack: unknown) => {
      if (typeof ack !== 'function') return;
      run()
        .then((res) => (ack as (r: T) => void)(res))
        .catch((err: unknown) => {
          log.error({ err }, 'emote handling failed');
          (ack as (r: AckResponse) => void)({ ok: false, error: 'INTERNAL', message: 'Erreur interne.' });
        });
    };
    socket.on('emote.send', (payload, ack) => guard(() => send(roomId, playerId, payload), ack));
    socket.on('emote.toggle', (payload, ack) => guard(() => toggle(roomId, playerId, payload), ack));
  });

  // ROOM fermée : on libère son état en mémoire.
  sockets.onRoomClosed((roomId) => state.delete(roomId));

  return { send, toggle, isEnabled: (roomId: string) => state.get(roomId)?.enabled ?? true };
}
