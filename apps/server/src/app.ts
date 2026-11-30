import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import type { RandomInt } from '@musicover/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import type { AppleMusicCatalog } from './apple-music/catalog.js';
import { createCatalog } from './apple-music/source.js';
import type { AppConfig } from './config.js';
import type { Db } from './db/types.js';
import { DomainError } from './errors.js';
import type { HttpDeps } from './http/deps.js';
import { registerPlayerRoutes } from './http/playerRoutes.js';
import { resolveJoinBaseUrl } from './network.js';
import { registerRoomRoutes } from './http/roomRoutes.js';
import { registerSelectionRoutes } from './http/selectionRoutes.js';
import { createPhotoService } from './players/photoService.js';
import { createSocketServer, type MusicoverIo } from './realtime/socketServer.js';
import { createRoomService, type RoomService } from './rooms/roomService.js';
import { createSelectionService } from './selection/selectionService.js';

export interface BuildOverrides {
  catalog?: AppleMusicCatalog;
  randomInt?: RandomInt;
}

export interface BuiltApp {
  app: FastifyInstance;
  io: MusicoverIo;
  rooms: RoomService;
}

export async function buildApp(db: Db, config: AppConfig, overrides: BuildOverrides = {}): Promise<BuiltApp> {
  const app = Fastify({
    logger: config.logger
      ? { redact: ['req.headers.authorization', 'req.headers.cookie', '*.token', '*.reconnectTokenHash'] }
      : false,
    bodyLimit: 64 * 1024,
    trustProxy: true,
  });

  const catalog = overrides.catalog ?? createCatalog(config.music);
  const rooms = createRoomService(db, { maxPlayersPerRoom: config.maxPlayersPerRoom, randomInt: overrides.randomInt });
  const photos = createPhotoService(db);
  const selection = createSelectionService(db, catalog);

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
    if (status === 413) return reply.code(413).send({ error: 'PAYLOAD_TOO_LARGE', message: 'Fichier trop lourd.' });
    if (status === 429) return reply.code(429).send({ error: 'RATE_LIMITED', message: 'Trop de requêtes, patiente.' });
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: 'BAD_REQUEST', message: 'Requête refusée.' });
    }
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send({ error: 'INTERNAL', message: 'Erreur interne.' });
  });

  const sockets = createSocketServer(app.server, { rooms, corsOrigins: config.corsOrigins, log: app.log });
  app.addHook('onClose', async () => sockets.close());

  const deps: HttpDeps = {
    rooms,
    photos,
    selection,
    catalog,
    joinBaseUrl: () => resolveJoinBaseUrl({ publicBaseUrl: config.publicBaseUrl, devWebPort: config.devWebPort }),
    syncRoom: sockets.syncRoom,
  };

  app.get('/api/health', async () => ({ ok: true, catalog: catalog.mode }));
  /** Base des liens d'invitation / QR code : jamais localhost (voir network.ts). */
  app.get('/api/config', async () => ({ joinBaseUrl: deps.joinBaseUrl() }));
  await registerRoomRoutes(app, deps);
  await registerPlayerRoutes(app, deps);
  await registerSelectionRoutes(app, deps);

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
