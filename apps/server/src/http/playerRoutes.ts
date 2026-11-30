import {
  PHOTO_MAX_BYTES,
  PHOTO_MIME_TYPES,
  compositionBodySchema,
  updateProfileBodySchema,
  uuidSchema,
} from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requirePlayer, type HttpDeps } from './deps.js';

export async function registerPlayerRoutes(app: FastifyInstance, deps: HttpDeps): Promise<void> {
  // Les images arrivent en binaire brut ; le type réel est revérifié sur les octets.
  app.addContentTypeParser(
    [...PHOTO_MIME_TYPES],
    { parseAs: 'buffer', bodyLimit: PHOTO_MAX_BYTES },
    (_req, body, done) => done(null, body),
  );

  /** État privé du joueur (ses morceaux, son nombre requis, bonus Malicieux). */
  app.get('/api/rooms/:code/me', async (req) => {
    const { player } = await requirePlayer(deps, req);
    return deps.rooms.getPrivateState(player.id);
  });

  app.patch('/api/rooms/:code/players/me', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    const body = updateProfileBodySchema.parse(req.body);
    await deps.rooms.updateNickname(room.id, player.id, body.nickname);
    await deps.syncRoom(room.id);
    return { ok: true };
  });

  app.put('/api/rooms/:code/players/me/photo', { bodyLimit: PHOTO_MAX_BYTES }, async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const photoId = await deps.photos.uploadPhoto(room.id, player.id, body);
    await deps.syncRoom(room.id);
    return { photoUrl: `/api/photos/${photoId}` };
  });

  app.put('/api/rooms/:code/players/me/composition', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    const body = compositionBodySchema.parse(req.body);
    await deps.photos.setComposition(room.id, player.id, body.items);
    await deps.syncRoom(room.id);
    return { ok: true };
  });

  app.get('/api/photos/:id', async (req, reply) => {
    const { id } = z.object({ id: uuidSchema }).parse(req.params);
    const photo = await deps.photos.getPhoto(id);
    if (!photo) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Photo introuvable.' });
    return reply
      .header('content-type', photo.mimeType)
      .header('cache-control', 'private, max-age=3600')
      .header('x-content-type-options', 'nosniff')
      .send(photo.data);
  });
}
