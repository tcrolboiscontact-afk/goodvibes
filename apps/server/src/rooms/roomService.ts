import { randomInt } from 'node:crypto';
import { MIN_PLAYERS, generateRoomCode, nicknameKey, type PublicRoomState, type RoomPreview } from '@musicover/shared';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { PlayerRow, RoomRow } from '../db/schema.js';
import { players, roomEvents, rooms } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { generateReconnectToken, hashToken, verifyToken } from '../security/tokens.js';
import { toPublicRoomState, toRoomPreview } from './publicDto.js';

export interface RoomServiceOptions {
  maxPlayersPerRoom: number;
  /** Injectable pour les tests (collisions de code). */
  generateCode?: () => string;
}

export interface NewSession {
  room: RoomRow;
  player: PlayerRow;
  /** Jeton en clair, renvoyé une seule fois au client. */
  token: string;
}

export interface AuthContext {
  room: RoomRow;
  player: PlayerRow;
}

const MAX_CODE_ATTEMPTS = 20;

function activeCount(list: PlayerRow[]): number {
  return list.filter((p) => p.status !== 'EXCLUDED').length;
}

export function createRoomService(db: Db, opts: RoomServiceOptions) {
  const generateCode = opts.generateCode ?? (() => generateRoomCode(randomInt));

  async function findActiveRoomByCode(code: string): Promise<RoomRow | undefined> {
    const [room] = await db
      .select()
      .from(rooms)
      .where(and(eq(rooms.joinCode, code), ne(rooms.status, 'CLOSED')))
      .limit(1);
    return room;
  }

  async function listPlayers(roomId: string): Promise<PlayerRow[]> {
    return db
      .select()
      .from(players)
      .where(eq(players.roomId, roomId))
      .orderBy(asc(players.joinedAt), asc(players.id));
  }

  async function createRoom(nickname: string): Promise<NewSession> {
    const token = generateReconnectToken();
    return db.transaction(async (tx) => {
      let room: RoomRow | undefined;
      for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS && !room; attempt++) {
        // L'index unique partiel (codes des ROOM non fermées) rend l'unicité atomique.
        [room] = await tx.insert(rooms).values({ joinCode: generateCode() }).onConflictDoNothing().returning();
      }
      if (!room) throw new DomainError('INTERNAL', 'Impossible de générer un code de ROOM, réessaie.');

      const [player] = await tx
        .insert(players)
        .values({
          roomId: room.id,
          nickname,
          nicknameKey: nicknameKey(nickname),
          isHost: true,
          reconnectTokenHash: hashToken(token),
        })
        .returning();
      if (!player) throw new DomainError('INTERNAL', 'Création du joueur impossible.');

      const [updated] = await tx
        .update(rooms)
        .set({ hostPlayerId: player.id, version: sql`${rooms.version} + 1` })
        .where(eq(rooms.id, room.id))
        .returning();
      await tx.insert(roomEvents).values({ roomId: room.id, actorPlayerId: player.id, eventType: 'room.created' });
      return { room: updated ?? room, player, token };
    });
  }

  async function joinRoom(code: string, nickname: string): Promise<NewSession> {
    const token = generateReconnectToken();
    const key = nicknameKey(nickname);
    return db.transaction(async (tx) => {
      // Verrou sur la ROOM : sérialise les inscriptions concurrentes (limite, unicité du pseudo).
      const [room] = await tx
        .select()
        .from(rooms)
        .where(and(eq(rooms.joinCode, code), ne(rooms.status, 'CLOSED')))
        .limit(1)
        .for('update');
      if (!room) throw new DomainError('ROOM_NOT_FOUND', 'Aucune ROOM ouverte avec ce code.');
      if (room.status !== 'LOBBY') throw new DomainError('REGISTRATION_CLOSED', 'Les inscriptions sont fermées.');

      const current = await tx.select().from(players).where(eq(players.roomId, room.id));
      if (activeCount(current) >= opts.maxPlayersPerRoom) {
        throw new DomainError('ROOM_FULL', 'La ROOM est complète.');
      }
      if (current.some((p) => p.status !== 'EXCLUDED' && p.nicknameKey === key)) {
        throw new DomainError('NICKNAME_TAKEN', 'Ce pseudo est déjà pris dans cette ROOM.');
      }

      const [player] = await tx
        .insert(players)
        .values({ roomId: room.id, nickname, nicknameKey: key, reconnectTokenHash: hashToken(token) })
        .returning();
      if (!player) throw new DomainError('INTERNAL', 'Inscription impossible.');
      const [updated] = await tx
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, room.id))
        .returning();
      return { room: updated ?? room, player, token };
    });
  }

  /** Vérifie l'identité d'un joueur (HTTP, Socket.IO, reconnexion). Message volontairement générique. */
  async function authenticate(code: string, playerId: string, token: string): Promise<AuthContext> {
    const unauthorized = new DomainError('UNAUTHORIZED', 'Session invalide ou expirée.');
    const room = await findActiveRoomByCode(code);
    if (!room) throw unauthorized;
    const [player] = await db
      .select()
      .from(players)
      .where(and(eq(players.id, playerId), eq(players.roomId, room.id)))
      .limit(1);
    if (!player || !verifyToken(token, player.reconnectTokenHash)) throw unauthorized;
    if (player.status === 'EXCLUDED') throw new DomainError('FORBIDDEN', 'Tu as été exclu de cette ROOM.');
    return { room, player };
  }

  async function getRoomState(roomId: string): Promise<PublicRoomState> {
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
    return toPublicRoomState(room, await listPlayers(roomId), opts.maxPlayersPerRoom);
  }

  async function getRoomPreview(code: string): Promise<RoomPreview> {
    const room = await findActiveRoomByCode(code);
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'Aucune ROOM ouverte avec ce code.');
    return toRoomPreview(room, activeCount(await listPlayers(room.id)));
  }

  /** Met à jour la présence. Sans effet sur un joueur exclu ou parti. Renvoie true si l'état a changé. */
  async function setPresence(playerId: string, connected: boolean): Promise<boolean> {
    const status = connected ? 'CONNECTED' : 'DISCONNECTED';
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(players)
        .set({ status, lastSeenAt: new Date() })
        .where(
          and(
            eq(players.id, playerId),
            inArray(players.status, ['CONNECTED', 'DISCONNECTED']),
            ne(players.status, status),
          ),
        )
        .returning();
      if (!updated) return false;
      await tx
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, updated.roomId));
      return true;
    });
  }

  /** Commande MDJ : ferme les inscriptions (LOBBY → SELECTION). Minimum de joueurs vérifié ici. */
  async function closeRegistration(roomId: string, actorPlayerId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
      if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
      if (room.hostPlayerId !== actorPlayerId) {
        throw new DomainError('FORBIDDEN', 'Seul le MDJ peut fermer les inscriptions.');
      }
      if (room.status !== 'LOBBY') throw new DomainError('INVALID_STATE', 'Les inscriptions sont déjà fermées.');
      const list = await tx.select().from(players).where(eq(players.roomId, roomId));
      const count = activeCount(list);
      if (count < MIN_PLAYERS) {
        throw new DomainError(
          'NOT_ENOUGH_PLAYERS',
          `Il faut au moins ${MIN_PLAYERS} joueurs (actuellement ${count}).`,
        );
      }
      await tx
        .update(rooms)
        .set({ status: 'SELECTION', version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, roomId));
      await tx.insert(roomEvents).values({
        roomId,
        actorPlayerId,
        eventType: 'room.registration_closed',
        payload: { playerCount: count },
      });
    });
  }

  return {
    createRoom,
    joinRoom,
    authenticate,
    getRoomState,
    getRoomPreview,
    setPresence,
    closeRegistration,
  };
}

export type RoomService = ReturnType<typeof createRoomService>;
