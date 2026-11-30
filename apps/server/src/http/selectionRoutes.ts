import { addSongBodySchema, catalogSearchQuerySchema, roomCodeSchema, uuidSchema } from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requirePlayer, type HttpDeps } from './deps.js';

export async function registerSelectionRoutes(app: FastifyInstance, deps: HttpDeps): Promise<void> {
  /** Recherche catalogue : réservée aux joueurs authentifiés d'une ROOM (quota Apple). */
  app.get(
    '/api/rooms/:code/catalog/search',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (req) => {
      await requirePlayer(deps, req);
      const { term } = catalogSearchQuerySchema.parse(req.query);
      return { results: await deps.catalog.search(term), mode: deps.catalog.mode };
    },
  );

  app.post('/api/rooms/:code/songs', async (req, reply) => {
    const { room, player } = await requirePlayer(deps, req);
    const { catalogId } = addSongBodySchema.parse(req.body);
    await deps.selection.addSong(room.id, player.id, catalogId);
    await deps.syncRoom(room.id);
    return reply.code(201).send(await deps.rooms.getPrivateState(player.id));
  });

  app.delete('/api/rooms/:code/songs/:selectionId', async (req) => {
    const { selectionId } = z
      .object({ code: roomCodeSchema, selectionId: uuidSchema })
      .parse(req.params);
    const { room, player } = await requirePlayer(deps, req);
    await deps.selection.removeSong(room.id, player.id, selectionId);
    await deps.syncRoom(room.id);
    return deps.rooms.getPrivateState(player.id);
  });
}
