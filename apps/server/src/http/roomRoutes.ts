import {
  createRoomBodySchema,
  joinRoomBodySchema,
  reconnectBodySchema,
  roomSettingsPatchSchema,
  type SessionResponse,
} from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import { codeParams, requirePlayer, strictLimit, type HttpDeps } from './deps.js';

export async function registerRoomRoutes(app: FastifyInstance, deps: HttpDeps): Promise<void> {
  const { rooms } = deps;
  const joinUrl = (code: string) => {
    const base = deps.joinBaseUrl();
    return base ? `${base}/r/${code}` : null;
  };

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
    await deps.syncRoom(session.room.id);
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
    const { room, player } = await requirePlayer(deps, req);
    await rooms.closeRegistration(room.id, player.id);
    await deps.syncRoom(room.id);
    return rooms.getRoomState(room.id);
  });

  app.patch('/api/rooms/:code/settings', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    const patch = roomSettingsPatchSchema.parse(req.body);
    await rooms.updateSettings(room.id, player.id, patch);
    await deps.syncRoom(room.id);
    return rooms.getRoomState(room.id);
  });
}
