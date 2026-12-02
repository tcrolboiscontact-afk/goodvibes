import { randomInt } from 'node:crypto';
import {
  DEFAULT_ROOM_SETTINGS,
  MIN_PLAYERS,
  generateRoomCode,
  allocateSongCounts,
  hostIsPlayer,
  nicknameKey,
  parseStoredSettings,
  roomSettingsSchema,
  usesSongRange,
  type PrivatePlayerState,
  type PublicGameState,
  type PublicRoomState,
  type RandomInt,
  type RoomPreview,
  type RoomSettingsPatch,
} from '@musicover/shared';
import { and, asc, count, eq, inArray, ne, sql } from 'drizzle-orm';
import type { PlayerRow, RoomRow } from '../db/schema.js';
import { photoCompositionItems, players, roomEvents, rooms, songSelections, userAchievements, userProfiles } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { generateReconnectToken, hashToken, verifyToken } from '../security/tokens.js';
import { equippedFromProfile } from '../accounts/achievementService.js';
import { toPrivatePlayerState, toPublicRoomState, toRoomPreview, type RoomSnapshot } from './publicDto.js';

export interface RoomServiceOptions {
  maxPlayersPerRoom: number;
  /** Injectable pour les tests (collisions de code). */
  generateCode?: () => string;
  /** Injectable pour les tests (tirage Malicieux). */
  randomInt?: RandomInt;
  /** Lecture de l'état de partie (moteur de jeu), injectée pour éviter une dépendance circulaire. */
  game?: GameReader;
}

export interface GameReader {
  getPublicGame(room: RoomRow, players: PlayerRow[]): Promise<PublicGameState | null>;
  getPrivateGame(
    room: RoomRow,
    player: PlayerRow,
  ): Promise<Pick<PrivatePlayerState, 'currentVote' | 'hostPlayback' | 'phonePlayback'>>;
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
/** Statuts avant lancement : identité, réglages et sélection encore modifiables. */
export const PRE_LAUNCH_STATUSES = ['LOBBY', 'SELECTION'] as const;

export const isActivePlayer = (p: PlayerRow) => p.status !== 'EXCLUDED';
const activeCount = (list: PlayerRow[]) => list.filter(isActivePlayer).length;

export function assertPreLaunch(room: RoomRow, message = 'La partie est déjà lancée.'): void {
  if (!(PRE_LAUNCH_STATUSES as readonly string[]).includes(room.status)) {
    throw new DomainError('INVALID_STATE', message);
  }
}

export function createRoomService(db: Db, opts: RoomServiceOptions) {
  const generateCode = opts.generateCode ?? (() => generateRoomCode(randomInt));
  const rand = opts.randomInt ?? randomInt;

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

  async function loadSnapshot(roomId: string): Promise<RoomSnapshot> {
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
    const list = await listPlayers(roomId);
    const ids = list.map((p) => p.id);
    const compositions = ids.length
      ? await db.select().from(photoCompositionItems).where(inArray(photoCompositionItems.playerId, ids))
      : [];
    const counts = await db
      .select({ playerId: songSelections.ownerPlayerId, n: count() })
      .from(songSelections)
      .where(eq(songSelections.roomId, roomId))
      .groupBy(songSelections.ownerPlayerId);
    // Cosmétiques équipés des joueurs connectés à un compte (lus en direct : un changement de
    // garde-robe se voit à la synchronisation suivante).
    const userIds = [...new Set(list.map((p) => p.userId).filter((id): id is string => id !== null))];
    const profiles = userIds.length
      ? await db
          .select()
          .from(userProfiles)
          .where(inArray(userProfiles.userId, userIds))
      : [];
    const byUser = new Map(profiles.map((p) => [p.userId, equippedFromProfile(p)]));
    return {
      room,
      players: list,
      compositions,
      selectionCounts: new Map(counts.map((c) => [c.playerId, Number(c.n)])),
      cosmetics: new Map(list.flatMap((p) => (p.userId && byUser.has(p.userId) ? [[p.id, byUser.get(p.userId)!] as const] : []))),
    };
  }

  async function createRoom(nickname: string): Promise<NewSession> {
    const token = generateReconnectToken();
    return db.transaction(async (tx) => {
      let room: RoomRow | undefined;
      for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS && !room; attempt++) {
        // L'index unique partiel (codes des ROOM non fermées) rend l'unicité atomique.
        [room] = await tx
          .insert(rooms)
          .values({ joinCode: generateCode(), settings: { ...DEFAULT_ROOM_SETTINGS } })
          .onConflictDoNothing()
          .returning();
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
      if (current.some((p) => isActivePlayer(p) && p.nicknameKey === key)) {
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
    if (player.status === 'EXCLUDED' || player.status === 'LEFT') {
      throw new DomainError('FORBIDDEN', 'Tu as été exclu de cette ROOM.');
    }
    return { room, player };
  }

  async function getRoomState(roomId: string): Promise<PublicRoomState> {
    const snap = await loadSnapshot(roomId);
    const state = toPublicRoomState(snap, opts.maxPlayersPerRoom);
    state.game = opts.game ? await opts.game.getPublicGame(snap.room, snap.players) : null;
    return state;
  }

  async function getPrivateState(playerId: string): Promise<PrivatePlayerState> {
    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) throw new DomainError('NOT_FOUND', 'Joueur introuvable.');
    const own = await db.select().from(songSelections).where(eq(songSelections.ownerPlayerId, playerId));
    const base = toPrivatePlayerState(player, own);
    const [room] = await db.select().from(rooms).where(eq(rooms.id, player.roomId)).limit(1);
    if (room?.status === 'FINISHED' && player.userId) {
      // Succès débloqués par cette partie : annoncés au seul joueur concerné.
      const unlocked = await db
        .select({ key: userAchievements.achievementKey })
        .from(userAchievements)
        .where(and(eq(userAchievements.userId, player.userId), eq(userAchievements.roomId, room.id)));
      base.newAchievements = unlocked.map((u) => u.key);
    }
    if (!opts.game || !room) return base;
    return { ...base, ...(await opts.game.getPrivateGame(room, player)) };
  }

  async function getRoomPreview(code: string): Promise<RoomPreview> {
    const room = await findActiveRoomByCode(code);
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'Aucune ROOM ouverte avec ce code.');
    return toRoomPreview(room, activeCount(await listPlayers(room.id)));
  }

  async function bumpVersion(tx: Pick<Db, 'update'>, roomId: string): Promise<void> {
    await tx
      .update(rooms)
      .set({ version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
      .where(eq(rooms.id, roomId));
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
      await bumpVersion(tx, updated.roomId);
      return true;
    });
  }

  /** Modifie le pseudo avant le lancement. */
  async function updateNickname(roomId: string, playerId: string, nickname: string): Promise<void> {
    const key = nicknameKey(nickname);
    await db.transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
      if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
      assertPreLaunch(room, 'Le pseudo ne peut plus être modifié.');
      const list = await tx.select().from(players).where(eq(players.roomId, roomId));
      if (list.some((p) => p.id !== playerId && isActivePlayer(p) && p.nicknameKey === key)) {
        throw new DomainError('NICKNAME_TAKEN', 'Ce pseudo est déjà pris dans cette ROOM.');
      }
      await tx.update(players).set({ nickname, nicknameKey: key }).where(eq(players.id, playerId));
      await bumpVersion(tx, roomId);
    });
  }

  /** Commande MDJ : réglages de la partie, modifiables jusqu'au lancement. */
  async function updateSettings(roomId: string, actorPlayerId: string, patch: RoomSettingsPatch): Promise<void> {
    await db.transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
      if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
      if (room.hostPlayerId !== actorPlayerId) throw new DomainError('FORBIDDEN', 'Réservé au MDJ.');
      assertPreLaunch(room, 'Les réglages sont figés après le lancement.');
      const current = parseStoredSettings(room.settings);
      // Le tirage Malicieux a lieu à la fermeture des inscriptions : on ne peut plus le changer ensuite.
      if (patch.malicious !== undefined && patch.malicious !== current.malicious && room.status !== 'LOBBY') {
        throw new DomainError('INVALID_STATE', 'Le mode Malicieux se règle avant la fermeture des inscriptions.');
      }
      // Idem pour le nombre aléatoire de musiques (min/max) : tiré à la fermeture des inscriptions.
      const drawKeys = ['maliciousCount', 'minSongsPerPlayer', 'maxSongsPerPlayer'] as const;
      if (room.status !== 'LOBBY' && drawKeys.some((k) => patch[k] !== undefined && patch[k] !== current[k])) {
        throw new DomainError('INVALID_STATE', 'Le nombre de musiques Malicieux se règle avant la fermeture des inscriptions.');
      }
      // L'affichage décide si le MDJ joue : il se choisit avant la fermeture des inscriptions.
      if (patch.display !== undefined && patch.display !== current.display && room.status !== 'LOBBY') {
        throw new DomainError('INVALID_STATE', 'L’affichage se choisit avant la fermeture des inscriptions.');
      }
      const next = roomSettingsSchema.parse({ ...current, ...patch });
      await tx.update(rooms).set({ settings: next }).where(eq(rooms.id, roomId));
      // En mode min/max, les nombres tirés au sort ne dépendent pas de songsPerPlayer.
      if (room.status === 'SELECTION' && next.songsPerPlayer !== current.songsPerPlayer && !usesSongRange(next)) {
        await tx
          .update(players)
          .set({
            requiredSongCount: sql`${next.songsPerPlayer} + CASE WHEN ${players.isMaliciousBonusSelected} THEN 1 ELSE 0 END`,
          })
          .where(and(eq(players.roomId, roomId), ne(players.status, 'EXCLUDED'), sql`${players.requiredSongCount} > 0`));
      }
      await tx.insert(roomEvents).values({
        roomId,
        actorPlayerId,
        eventType: 'room.settings_updated',
        payload: { ...patch },
      });
      await bumpVersion(tx, roomId);
    });
  }

  /**
   * Commande MDJ : ferme les inscriptions (LOBBY → SELECTION). Minimum de joueurs vérifié ici.
   * Fixe le nombre de musiques de chaque joueur et effectue le tirage Malicieux (GAME_RULES §4).
   */
  async function closeRegistration(roomId: string, actorPlayerId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
      if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
      if (room.hostPlayerId !== actorPlayerId) {
        throw new DomainError('FORBIDDEN', 'Seul le MDJ peut fermer les inscriptions.');
      }
      if (room.status !== 'LOBBY') throw new DomainError('INVALID_STATE', 'Les inscriptions sont déjà fermées.');
      const settings = parseStoredSettings(room.settings);
      // Double affichage : l'appareil du MDJ est l'écran principal, le MDJ ne joue pas (VALIDÉ 30/11).
      const hostPlays = hostIsPlayer(settings);
      const all = (await tx.select().from(players).where(eq(players.roomId, roomId))).filter(isActivePlayer);
      const list = all.filter((p) => hostPlays || !p.isHost);
      if (list.length < MIN_PLAYERS) {
        throw new DomainError(
          'NOT_ENOUGH_PLAYERS',
          `Il faut au moins ${MIN_PLAYERS} joueurs (actuellement ${list.length}).`,
        );
      }
      const allocation = allocateSongCounts(list.map((p) => p.id), settings, rand);
      let drawn = 0;
      for (const p of all) {
        const a = allocation.get(p.id);
        if (a?.bonus) drawn++;
        await tx
          .update(players)
          .set({ isMaliciousBonusSelected: a?.bonus ?? false, requiredSongCount: a?.requiredSongCount ?? 0 })
          .where(eq(players.id, p.id));
      }
      await tx
        .update(rooms)
        .set({ status: 'SELECTION', version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, roomId));
      // Journal : nombre de joueurs tirés seulement (l'identité et les nombres individuels restent privés).
      await tx.insert(roomEvents).values({
        roomId,
        actorPlayerId,
        eventType: 'room.registration_closed',
        payload: { playerCount: list.length, maliciousDrawn: drawn, songRange: usesSongRange(settings) },
      });
    });
  }

  /** Lie le joueur à son compte Google (privé) : son historique sera enregistré en fin de partie. */
  async function linkAccount(playerId: string, userId: string): Promise<void> {
    await db.update(players).set({ userId }).where(eq(players.id, playerId));
  }

  /** Avatar du compte lié, montré quand le joueur n'a pas de photo dans la ROOM. */
  async function setAvatar(playerId: string, avatarCode: string): Promise<void> {
    await db.update(players).set({ avatarCode }).where(eq(players.id, playerId));
  }

  return {
    linkAccount,
    setAvatar,
    createRoom,
    joinRoom,
    authenticate,
    loadSnapshot,
    getRoomState,
    getPrivateState,
    getRoomPreview,
    setPresence,
    updateNickname,
    updateSettings,
    closeRegistration,
    listPlayers,
  };
}

export type RoomService = ReturnType<typeof createRoomService>;
