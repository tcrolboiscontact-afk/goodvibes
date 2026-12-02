import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import type { AccountService } from './accountService.js';
import { SESSION_COOKIE } from './accountRoutes.js';
import { isAdmin, type VipService } from './vip.js';

export interface AdminRoutesDeps {
  db: Db;
  accounts: AccountService;
  vip: VipService;
}

const grantSchema = z
  .object({
    code: z.string().min(8).max(12),
    /** Durée en jours (1 à 10 ans), null : sans fin. */
    days: z.number().int().min(1).max(3650).nullable(),
  })
  .strict();

/**
 * Interface d'administration cachée (demande de Tim, 02/12/2026) : donner ou retirer le statut VIP.
 * Réservée aux comptes administrateurs (vip.ts) ; pour tout autre compte, les routes répondent 404
 * comme si elles n'existaient pas. Écritures protégées par le jeton CSRF et journalisées.
 */
export async function registerAdminRoutes(app: FastifyInstance, deps: AdminRoutesDeps): Promise<void> {
  const limit = { rateLimit: { max: 60, timeWindow: '1 minute' } };

  async function requireAdmin(req: FastifyRequest, write: boolean) {
    const row = await deps.accounts.fromSession(req.cookies[SESSION_COOKIE]);
    if (!row || !(await isAdmin(deps.db, row.user.id))) throw new DomainError('NOT_FOUND', 'Page introuvable.');
    if (write && req.headers['x-csrf-token'] !== row.session.csrfToken) throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    return row;
  }

  app.get('/api/admin/me', { config: limit }, async (req) => {
    await requireAdmin(req, false);
    return { admin: true };
  });

  app.get('/api/admin/vip', { config: limit }, async (req) => {
    await requireAdmin(req, false);
    return { vips: await deps.vip.list() };
  });

  app.get('/api/admin/accounts/:code', { config: limit }, async (req) => {
    await requireAdmin(req, false);
    const { code } = z.object({ code: z.string().min(8).max(12) }).parse(req.params);
    return deps.vip.lookup(code);
  });

  app.post('/api/admin/vip', { config: limit }, async (req) => {
    const row = await requireAdmin(req, true);
    const { code, days } = grantSchema.parse(req.body);
    const result = await deps.vip.grant(row.user.id, code, days);
    req.log.info({ admin: row.user.id, target: result.userId, days }, 'admin vip grant');
    return result;
  });

  app.delete('/api/admin/vip/:userId', { config: limit }, async (req) => {
    const row = await requireAdmin(req, true);
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.params);
    await deps.vip.revoke(row.user.id, userId);
    req.log.info({ admin: row.user.id, target: userId }, 'admin vip revoke');
    return { ok: true };
  });
}
