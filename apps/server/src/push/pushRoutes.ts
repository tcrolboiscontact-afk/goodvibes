import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AccountService } from '../accounts/accountService.js';
import { SESSION_COOKIE } from '../accounts/accountRoutes.js';
import { DomainError } from '../errors.js';
import type { PushService } from './pushService.js';

const endpointSchema = z
  .string()
  .url()
  .max(1000)
  .refine((u) => u.startsWith('https://'), 'HTTPS requis');

const subscribeSchema = z
  .object({
    endpoint: endpointSchema,
    keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
    onlineReady: z.boolean(),
    friendInvites: z.boolean(),
  })
  .strip();

/** Notifications : configuration publique et abonnement de l'appareil (compte requis). */
export async function registerPushRoutes(app: FastifyInstance, deps: { accounts: AccountService; push: PushService }) {
  async function requireAccount(req: FastifyRequest, mutation: boolean) {
    const row = await deps.accounts.fromSession(req.cookies[SESSION_COOKIE]);
    if (!row) throw new DomainError('UNAUTHORIZED', 'Connecte-toi à ton compte.');
    if (mutation && req.headers['x-csrf-token'] !== row.session.csrfToken) throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    return row;
  }

  app.get('/api/push/config', async () => ({ enabled: deps.push.enabled, publicKey: deps.push.publicKey }));

  /** Réglages de cet appareil (l'adresse d'abonnement vient du navigateur). */
  app.post('/api/push/lookup', async (req) => {
    const row = await requireAccount(req, true);
    const { endpoint } = z.object({ endpoint: endpointSchema }).parse(req.body);
    return { subscription: await deps.push.lookup(row.user.id, endpoint) };
  });

  app.put('/api/push/subscription', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const row = await requireAccount(req, true);
    if (!deps.push.enabled) throw new DomainError('INVALID_STATE', 'Notifications non configurées sur ce serveur.');
    return { subscription: await deps.push.subscribe(row.user.id, subscribeSchema.parse(req.body)) };
  });

  app.post('/api/push/unsubscribe', async (req) => {
    const row = await requireAccount(req, true);
    const { endpoint } = z.object({ endpoint: endpointSchema }).parse(req.body);
    await deps.push.unsubscribe(row.user.id, endpoint);
    return { ok: true };
  });
}
