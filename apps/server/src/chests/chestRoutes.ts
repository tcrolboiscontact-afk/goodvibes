import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { SESSION_COOKIE } from '../accounts/accountRoutes.js';
import type { AccountService } from '../accounts/accountService.js';
import { DomainError } from '../errors.js';
import type { ChestService } from './chestService.js';

/** Coffres du compte (demande de Tim, 02/12/2026) : liste et ouverture. */
export async function registerChestRoutes(app: FastifyInstance, deps: { accounts: AccountService; chests: ChestService }): Promise<void> {
  async function requireUser(req: FastifyRequest, mutation: boolean) {
    const row = await deps.accounts.fromSession(req.cookies[SESSION_COOKIE]);
    if (!row) throw new DomainError('UNAUTHORIZED', 'Connecte-toi à ton compte.');
    if (mutation && req.headers['x-csrf-token'] !== row.session.csrfToken) {
      throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    }
    return row;
  }

  app.get('/api/account/chests', async (req) => {
    const row = await requireUser(req, false);
    return deps.chests.state(row.user.id);
  });

  app.post('/api/account/chests/:id/open', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => {
    const row = await requireUser(req, true);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    return deps.chests.open(row.user.id, id);
  });
}
