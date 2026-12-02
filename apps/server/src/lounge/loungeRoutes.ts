import { loungeUpdateSchema } from '@musicover/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { SESSION_COOKIE } from '../accounts/accountRoutes.js';
import type { AccountService } from '../accounts/accountService.js';
import { DomainError } from '../errors.js';
import type { LoungeService } from './loungeService.js';

export interface LoungeRoutesDeps {
  accounts: AccountService;
  lounge: LoungeService;
  /** Refuse (403) si les deux comptes ne sont pas amis. */
  requireFriend: (userId: string, friendId: string) => Promise<void>;
}

/** « Ma salle » (demande de Tim, 02/12/2026) : la sienne en édition, celle d'un ami en visite. */
export async function registerLoungeRoutes(app: FastifyInstance, deps: LoungeRoutesDeps): Promise<void> {
  async function requireUser(req: FastifyRequest, mutation: boolean) {
    const row = await deps.accounts.fromSession(req.cookies[SESSION_COOKIE]);
    if (!row) throw new DomainError('UNAUTHORIZED', 'Connecte-toi à ton compte.');
    if (mutation && req.headers['x-csrf-token'] !== row.session.csrfToken) {
      throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    }
    return row;
  }

  async function friendOf(req: FastifyRequest, mutation: boolean) {
    const row = await requireUser(req, mutation);
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.params);
    if (userId !== row.user.id) await deps.requireFriend(row.user.id, userId);
    return { me: row.user.id, friendId: userId };
  }

  app.get('/api/lounge', async (req) => {
    const row = await requireUser(req, false);
    return deps.lounge.view(row.user.id, row.user.id);
  });

  app.put('/api/lounge', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const row = await requireUser(req, true);
    return deps.lounge.update(row.user.id, loungeUpdateSchema.parse(req.body));
  });

  app.get('/api/friends/:userId/lounge', async (req) => {
    const { me, friendId } = await friendOf(req, false);
    return deps.lounge.view(friendId, me);
  });

  app.post('/api/friends/:userId/lounge/like', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => {
    const { me, friendId } = await friendOf(req, true);
    return deps.lounge.like(friendId, me, true);
  });

  app.delete('/api/friends/:userId/lounge/like', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => {
    const { me, friendId } = await friendOf(req, true);
    return deps.lounge.like(friendId, me, false);
  });
}
