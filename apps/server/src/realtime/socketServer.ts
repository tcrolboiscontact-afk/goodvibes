import { socketAuthSchema, type ClientToServerEvents, type ServerToClientEvents } from '@musicover/shared';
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
type MusicoverSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export interface SocketServerDeps {
  rooms: RoomService;
  corsOrigins: string[];
  log: FastifyBaseLogger;
}

const roomChannel = (roomId: string) => `room:${roomId}`;

export function createSocketServer(httpServer: HttpServer, deps: SocketServerDeps) {
  const { rooms, log } = deps;
  const io: MusicoverIo = new Server(httpServer, {
    cors: { origin: deps.corsOrigins },
    serveClient: false,
  });

  /** Nombre de sockets ouverts par joueur (plusieurs onglets possibles). */
  const openSockets = new Map<string, number>();

  async function broadcastRoomState(roomId: string): Promise<void> {
    const state = await rooms.getRoomState(roomId);
    io.to(roomChannel(roomId)).emit('room.state', state);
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
    void socket.join(roomChannel(roomId));
    openSockets.set(playerId, (openSockets.get(playerId) ?? 0) + 1);

    void (async () => {
      try {
        await rooms.setPresence(playerId, true);
        await broadcastRoomState(roomId);
      } catch (err) {
        log.error({ err }, 'socket connection handling failed');
      }
    })();

    socket.on('room.close_registration', (ack) => {
      if (typeof ack !== 'function') return;
      rooms
        .closeRegistration(roomId, playerId)
        .then(() => broadcastRoomState(roomId))
        .then(() => ack({ ok: true }))
        .catch((err: unknown) => {
          if (err instanceof DomainError) ack({ ok: false, error: err.code, message: err.message });
          else {
            log.error({ err }, 'close_registration failed');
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
          if (await rooms.setPresence(playerId, false)) await broadcastRoomState(roomId);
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

  return { io, broadcastRoomState, close };
}
