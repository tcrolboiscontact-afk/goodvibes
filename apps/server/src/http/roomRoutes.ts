import {
  createRoomBodySchema,
  joinRoomBodySchema,
  reconnectBodySchema,
  roomCodeSchema,
  type SessionResponse,
} from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { RoomService } from '../rooms/roomService.js';
import { readBearer } from './auth.js';

export interface RoomRoutesDeps {
  rooms: RoomService;
  publicWebUrl: string;
  /** Diffuse l'état à jour du lobby aux sockets de la ROOM. */
  broadcastRoomState: (roomId: string) => Promise<void>;
}

const codeParams = z.object({ code: roomCodeSchema });

export async function registerRoomRoutes(app: FastifyInstance, deps: RoomRoutesDeps): Promise<void> {
  const { rooms } = deps;
  const joinUrl = (code: string) => `${deps.publicWebUrl}/r/${code}`;
  // Limite stricte sur les routes sensibles (sans effet si le plugin n'est pas enregistré, ex. en test).
  const strictLimit = { rateLimit: { max: 20, timeWindow: '1 minute' } };

  app.post('/api/rooms', { config: strictLimit }, async (req, reply) => {
    const body = createRoomBodySchema.parse(req.body);
    const session = await rooms.createRoom(body.nickname);
    const res: SessionResponse = {
      playerId: session.player.id,
      token: session.token,
      joinUrl: joinUrl(session.room.joinCode),
      room: await rooms.getRoomState(session.room.id),
    };
    return reply.code(201).send(res);
  });

  app.get('/api/rooms/:code', async (req) => {
    const { code } = codeParams.parse(req.params);
    return rooms.getRoomPreview(code);
  });

  app.post('/api/rooms/:code/players', { config: strictLimit }, async (req, reply) => {
    const { code } = codeParams.parse(req.params);
    const body = joinRoomBodySchema.parse(req.body);
    const session = await rooms.joinRoom(code, body.nickname);
    await deps.broadcastRoomState(session.room.id);
    const res: SessionResponse = {
      playerId: session.player.id,
      token: session.token,
      joinUrl: joinUrl(code),
      room: await rooms.getRoomState(session.room.id),
    };
    return reply.code(201).send(res);
  });

  app.post('/api/rooms/:code/reconnect', { config: strictLimit }, async (req) => {
    const { code } = codeParams.parse(req.params);
    const body = reconnectBodySchema.parse(req.body);
    const { room, player } = await rooms.authenticate(code, body.playerId, body.token);
    const res: SessionResponse = {
      playerId: player.id,
      joinUrl: joinUrl(code),
      room: await rooms.getRoomState(room.id),
    };
    return res;
  });

  app.post('/api/rooms/:code/close-registration', async (req) => {
    const { code } = codeParams.parse(req.params);
    const { playerId, token } = readBearer(req);
    const { room, player } = await rooms.authenticate(code, playerId, token);
    await rooms.closeRegistration(room.id, player.id);
    await deps.broadcastRoomState(room.id);
    return rooms.getRoomState(room.id);
  });
}
