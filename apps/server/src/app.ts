import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import type { AppConfig } from './config.js';
import type { Db } from './db/types.js';
import { DomainError } from './errors.js';
import { registerRoomRoutes } from './http/roomRoutes.js';
import { createSocketServer, type MusicoverIo } from './realtime/socketServer.js';
import { createRoomService, type RoomService } from './rooms/roomService.js';

export interface BuiltApp {
  app: FastifyInstance;
  io: MusicoverIo;
  rooms: RoomService;
}

export async function buildApp(db: Db, config: AppConfig): Promise<BuiltApp> {
  const app = Fastify({
    logger: config.logger
      ? { redact: ['req.headers.authorization', 'req.headers.cookie', '*.token', '*.reconnectTokenHash'] }
      : false,
    bodyLimit: 64 * 1024,
    trustProxy: true,
  });

  const rooms = createRoomService(db, { maxPlayersPerRoom: config.maxPlayersPerRoom });

  await app.register(cors, { origin: config.corsOrigins });
  if (config.rateLimit) await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof DomainError) {
      return reply.code(err.httpStatus).send({ error: err.code, message: err.message });
    }
    if (err instanceof ZodError) {
      const message = err.issues[0]?.message ?? 'Requête invalide.';
      return reply.code(400).send({ error: 'VALIDATION', message });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: status === 429 ? 'RATE_LIMITED' : 'BAD_REQUEST', message: 'Requête refusée.' });
    }
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send({ error: 'INTERNAL', message: 'Erreur interne.' });
  });

  const sockets = createSocketServer(app.server, { rooms, corsOrigins: config.corsOrigins, log: app.log });
  app.addHook('onClose', async () => sockets.close());

  app.get('/api/health', async () => ({ ok: true }));
  await registerRoomRoutes(app, {
    rooms,
    publicWebUrl: config.publicWebUrl,
    broadcastRoomState: sockets.broadcastRoomState,
  });

  // Production : le serveur sert aussi le front (SPA).
  if (config.webDistDir) {
    const root = resolve(config.webDistDir);
    if (existsSync(root)) {
      await app.register(fastifyStatic, { root, wildcard: false });
      app.setNotFoundHandler((req, reply) => {
        if (req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/socket.io/')) {
          return reply.sendFile('index.html');
        }
        return reply.code(404).send({ error: 'NOT_FOUND', message: 'Ressource introuvable.' });
      });
    } else {
      app.log.warn('WEB_DIST_DIR introuvable, front non servi');
    }
  }

  return { app, io: sockets.io, rooms };
}
