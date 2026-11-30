import { adjustScoreBodySchema, castVoteBodySchema, confirmVoteBodySchema, roomCodeSchema, uuidSchema } from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { GameScheduler } from '../game/scheduler.js';
import type { GameService } from '../game/gameService.js';
import { requirePlayer, type HttpDeps } from './deps.js';

export interface GameRoutesDeps extends HttpDeps {
  game: GameService;
  scheduler: GameScheduler;
  /** Révoque les sessions d'un joueur exclu. */
  revoke: (playerId: string) => void;
}

/** Partie : lancement, votes et commandes MDJ. Chaque commande MDJ est autorisée côté serveur et journalisée. */
export async function registerGameRoutes(app: FastifyInstance, deps: GameRoutesDeps): Promise<void> {
  const { game } = deps;
  const changed = async (roomId: string) => {
    await deps.syncRoom(roomId);
    await deps.scheduler.refresh(roomId);
  };

  app.post('/api/rooms/:code/start', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    await game.start(room.id, player.id);
    await changed(room.id);
    return { ok: true };
  });

  app.put('/api/rooms/:code/rounds/current/vote', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    const { guessedPlayerId } = castVoteBodySchema.parse(req.body);
    await game.castVote(room.id, player.id, guessedPlayerId);
    // Seul le joueur voit son choix ; les autres ne voient rien tant qu'il n'a pas confirmé.
    await deps.syncRoom(room.id);
    return deps.rooms.getPrivateState(player.id);
  });

  app.post('/api/rooms/:code/rounds/current/vote/confirm', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    const { guessedPlayerId } = confirmVoteBodySchema.parse(req.body ?? {});
    await game.confirmVote(room.id, player.id, guessedPlayerId);
    await deps.syncRoom(room.id);
    return deps.rooms.getPrivateState(player.id);
  });

  const hostCommand = (path: string, run: (roomId: string, actorId: string) => Promise<unknown>) =>
    app.post(`/api/rooms/:code${path}`, async (req) => {
      const { room, player } = await requirePlayer(deps, req);
      await run(room.id, player.id);
      await changed(room.id);
      return { ok: true };
    });

  hostCommand('/pause', (roomId, actorId) => game.pause(roomId, actorId));
  hostCommand('/resume', (roomId, actorId) => game.resume(roomId, actorId));
  hostCommand('/rounds/current/restart', (roomId, actorId) => game.restartRound(roomId, actorId));
  hostCommand('/rounds/current/skip', (roomId, actorId) => game.skipRound(roomId, actorId));
  hostCommand('/new-game', (roomId, actorId) => game.newGame(roomId, actorId));

  app.post('/api/rooms/:code/players/:playerId/exclude', async (req) => {
    const { playerId: targetId } = z.object({ code: roomCodeSchema, playerId: uuidSchema }).parse(req.params);
    const { room, player } = await requirePlayer(deps, req);
    const status = await game.excludePlayer(room.id, player.id, targetId);
    deps.revoke(targetId);
    await changed(room.id);
    return { ok: true, status };
  });

  app.post('/api/rooms/:code/scores/adjust', async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    const body = adjustScoreBodySchema.parse(req.body);
    await game.adjustScore(room.id, player.id, body.playerId, body.delta, body.reason);
    await changed(room.id);
    return { ok: true };
  });
}
