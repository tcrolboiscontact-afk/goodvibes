import {
  playbackEventSchema,
  socketAuthSchema,
  type ClientToServerEvents,
  type PlaybackEvent,
  type ServerToClientEvents,
} from '@musicover/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { DomainError } from '../errors.js';
import type { RoomService } from '../rooms/roomService.js';

interface SocketData {
  roomId: string;
  playerId: string;
}

export type MusicoverIo = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
export type MusicoverSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export interface SocketServerDeps {
  rooms: RoomService;
  corsOrigins: string[];
  log: FastifyBaseLogger;
  /** Événements de lecture du MDJ, transmis au moteur de jeu. */
  onPlayback?: (roomId: string, playerId: string, event: PlaybackEvent) => Promise<void>;
}

/** Canal public de la ROOM : reçoit uniquement des DTO publics. */
export const roomChannel = (roomId: string) => `room:${roomId}`;
/** Canal privé d'un joueur : ses propres données (sélection, bonus Malicieux…). */
export const playerChannel = (playerId: string) => `player:${playerId}`;

export function createSocketServer(httpServer: HttpServer, deps: SocketServerDeps) {
  const { rooms, log } = deps;
  const io: MusicoverIo = new Server(httpServer, {
    cors: { origin: deps.corsOrigins },
    serveClient: false,
  });

  /** Nombre de sockets ouverts par joueur (plusieurs onglets possibles). */
  const openSockets = new Map<string, number>();
  /** Écouteurs de connexion / déconnexion (moteur de jeu : pause auto du MDJ, etc.). */
  const presenceListeners: Array<(roomId: string, playerId: string, connected: boolean) => void> = [];
  /** Modules qui ajoutent leurs propres événements au socket (ex. emotes). */
  const connectionHandlers: Array<(socket: MusicoverSocket) => void> = [];
  /** Modules prévenus à la fermeture d'une ROOM (libération de leur état en mémoire). */
  const roomClosedListeners: Array<(roomId: string) => void> = [];

  async function emitPrivate(playerId: string): Promise<void> {
    io.to(playerChannel(playerId)).emit('player.private', await rooms.getPrivateState(playerId));
  }

  /** Diffuse l'état public à la ROOM et l'état privé à chaque joueur connecté. */
  async function syncRoom(roomId: string): Promise<void> {
    const snapshot = await rooms.getRoomState(roomId);
    io.to(roomChannel(roomId)).emit('room.state', snapshot);
    await Promise.all(snapshot.players.filter((p) => openSockets.has(p.id)).map((p) => emitPrivate(p.id)));
  }

  // Authentification à la connexion : code de ROOM + identifiant joueur + jeton.
  io.use((socket, next) => {
    const parsed = socketAuthSchema.safeParse(socket.handshake.auth);
    if (!parsed.success) return next(new Error('UNAUTHORIZED'));
    const { roomCode, playerId, token } = parsed.data;
    rooms
      .authenticate(roomCode, playerId, token)
      .then(({ room, player }) => {
        socket.data.roomId = room.id;
        socket.data.playerId = player.id;
        next();
      })
      .catch((err: unknown) => next(new Error(err instanceof DomainError ? err.code : 'UNAUTHORIZED')));
  });

  io.on('connection', (socket: MusicoverSocket) => {
    const { roomId, playerId } = socket.data;
    void socket.join([roomChannel(roomId), playerChannel(playerId)]);
    openSockets.set(playerId, (openSockets.get(playerId) ?? 0) + 1);
    for (const h of connectionHandlers) h(socket);

    void (async () => {
      try {
        const changed = await rooms.setPresence(playerId, true);
        if (changed) for (const l of presenceListeners) l(roomId, playerId, true);
        await syncRoom(roomId);
      } catch (err) {
        log.error({ err }, 'socket connection handling failed');
      }
    })();

    socket.on('room.close_registration', (ack) => {
      if (typeof ack !== 'function') return;
      rooms
        .closeRegistration(roomId, playerId)
        .then(() => syncRoom(roomId))
        .then(() => ack({ ok: true }))
        .catch((err: unknown) => {
          if (err instanceof DomainError) ack({ ok: false, error: err.code, message: err.message });
          else {
            log.error({ err }, 'close_registration failed');
            ack({ ok: false, error: 'INTERNAL', message: 'Erreur interne.' });
          }
        });
    });

    socket.on('game.playback', (event, ack) => {
      if (typeof ack !== 'function') return;
      const parsed = playbackEventSchema.safeParse(event);
      if (!parsed.success || !deps.onPlayback) {
        ack({ ok: false, error: 'VALIDATION', message: 'Événement invalide.' });
        return;
      }
      deps
        .onPlayback(roomId, playerId, parsed.data)
        .then(() => ack({ ok: true }))
        .catch((err: unknown) => {
          if (err instanceof DomainError) ack({ ok: false, error: err.code, message: err.message });
          else {
            log.error({ err }, 'playback event failed');
            ack({ ok: false, error: 'INTERNAL', message: 'Erreur interne.' });
          }
        });
    });

    socket.on('disconnect', () => {
      const remaining = (openSockets.get(playerId) ?? 1) - 1;
      if (remaining > 0) {
        openSockets.set(playerId, remaining);
        return;
      }
      openSockets.delete(playerId);
      void (async () => {
        try {
          // Un autre socket a pu se reconnecter entre-temps.
          if (openSockets.has(playerId)) return;
          if (await rooms.setPresence(playerId, false)) {
            for (const l of presenceListeners) l(roomId, playerId, false);
            await syncRoom(roomId);
          }
        } catch (err) {
          log.error({ err }, 'socket disconnect handling failed');
        }
      })();
    });
  });

  async function close(): Promise<void> {
    io.disconnectSockets(true);
    io.engine.close();
  }

  function onPresence(listener: (roomId: string, playerId: string, connected: boolean) => void): void {
    presenceListeners.push(listener);
  }

  function onConnection(handler: (socket: MusicoverSocket) => void): void {
    connectionHandlers.push(handler);
  }

  function onRoomClosed(listener: (roomId: string) => void): void {
    roomClosedListeners.push(listener);
  }

  /** Révoque la session d'un joueur (exclusion) : prévient ses onglets puis les déconnecte. */
  function revoke(playerId: string): void {
    io.to(playerChannel(playerId)).emit('session.revoked', { reason: 'EXCLUDED' });
    io.in(playerChannel(playerId)).disconnectSockets(true);
  }

  /** ROOM fermée : prévient tous ses clients puis les déconnecte. */
  function closeRoomChannel(roomId: string): void {
    io.to(roomChannel(roomId)).emit('session.revoked', { reason: 'ROOM_CLOSED' });
    io.in(roomChannel(roomId)).disconnectSockets(true);
    for (const l of roomClosedListeners) l(roomId);
  }

  return { io, syncRoom, emitPrivate, onPresence, onConnection, onRoomClosed, revoke, closeRoomChannel, close };
}

export type SocketServer = ReturnType<typeof createSocketServer>;
