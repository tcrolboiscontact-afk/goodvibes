import {
  PHOTO_MAX_BYTES,
  compositionBodySchema,
  equipCosmeticsBodySchema,
  isValidRoomCode,
  normalizeRoomCode,
  updateProfileBodySchema,
} from '@musicover/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { requirePlayer, type HttpDeps } from '../http/deps.js';
import type { PhotoService } from '../players/photoService.js';
import { toAccountView, type AccountService } from './accountService.js';
import type { AchievementService } from './achievementService.js';
import type { HistoryService } from './historyService.js';
import type { GoogleAuth } from './google.js';

export const SESSION_COOKIE = 'mc_session';
const OAUTH_COOKIE = 'mc_oauth';

export interface AccountRoutesDeps extends HttpDeps {
  accounts: AccountService;
  history: HistoryService;
  achievements: AchievementService;
  db: Db;
  photos: PhotoService;
  /** null : connexion Google non configurée (bouton masqué). */
  google: GoogleAuth | null;
  secureCookies: boolean;
}

/**
 * Comptes (VALIDÉ 30/11/2026) : connexion Google, profil par défaut, suppression.
 * Session : cookie httpOnly, SameSite=Lax, Secure en production ; mutations protégées par un
 * jeton CSRF (en-tête x-csrf-token) lié à la session.
 */
export async function registerAccountRoutes(app: FastifyInstance, deps: AccountRoutesDeps): Promise<void> {
  const { accounts } = deps;
  const cookieBase = { httpOnly: true, sameSite: 'lax' as const, secure: deps.secureCookies, path: '/' };
  const authLimit = { rateLimit: { max: 20, timeWindow: '1 minute' } };

  async function current(req: FastifyRequest) {
    return accounts.fromSession(req.cookies[SESSION_COOKIE]);
  }

  async function requireAccount(req: FastifyRequest, mutation: boolean) {
    const row = await current(req);
    if (!row) throw new DomainError('UNAUTHORIZED', 'Connecte-toi à ton compte.');
    if (mutation && req.headers['x-csrf-token'] !== row.session.csrfToken) {
      throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    }
    return row;
  }

  app.get('/api/auth/config', async () => ({ google: deps.google !== null }));

  /**
   * ?room=CODE : connexion lancée depuis une invitation (QR code / lien) ; après Google, le
   * joueur revient sur /r/CODE. Seul un code de ROOM valide est accepté (pas de redirection ouverte).
   */
  app.get('/api/auth/google', { config: authLimit }, async (req, reply) => {
    if (!deps.google) throw new DomainError('NOT_FOUND', 'Connexion Google non configurée.');
    const rawRoom = (req.query as { room?: unknown }).room;
    const room = typeof rawRoom === 'string' ? normalizeRoomCode(rawRoom) : '';
    const { url, state, codeVerifier } = deps.google.start();
    const value = isValidRoomCode(room) ? `${state}.${codeVerifier}.${room}` : `${state}.${codeVerifier}`;
    reply.setCookie(OAUTH_COOKIE, value, { ...cookieBase, path: '/api/auth', maxAge: 600 });
    return reply.redirect(url);
  });

  app.get('/api/auth/google/callback', { config: authLimit }, async (req, reply: FastifyReply) => {
    const stored = req.cookies[OAUTH_COOKIE];
    const [state, verifier, rawRoom] = stored?.split('.') ?? [];
    const room = rawRoom && isValidRoomCode(rawRoom) ? rawRoom : null;
    const fail = () =>
      reply.clearCookie(OAUTH_COOKIE, { path: '/api/auth' }).redirect(room ? `/r/${room}?erreur=connexion` : '/compte?erreur=connexion');
    if (!deps.google) return fail();
    const q = z.object({ code: z.string().min(1).max(2000), state: z.string().min(1).max(200) }).safeParse(req.query);
    if (!q.success || !state || !verifier || state !== q.data.state) return fail();
    try {
      const identity = await deps.google.exchange(q.data.code, verifier);
      const user = await accounts.upsertFromGoogle(identity);
      const session = await accounts.createSession(user.id);
      reply.clearCookie(OAUTH_COOKIE, { path: '/api/auth' });
      reply.setCookie(SESSION_COOKIE, session.token, { ...cookieBase, expires: session.expiresAt });
      return reply.redirect(room ? `/r/${room}` : '/compte');
    } catch {
      return fail();
    }
  });

  app.get('/api/account', async (req) => {
    const row = await requireAccount(req, false);
    return { account: toAccountView(row.user, row.profile), csrfToken: row.session.csrfToken };
  });

  /** Statistiques de toutes les parties terminées du compte (demande de Tim, 01/12/2026). */
  app.get('/api/account/stats', async (req) => {
    const row = await requireAccount(req, false);
    return deps.history.statsFor(deps.db, row.user.id);
  });

  /** Succès (progression, dates de déblocage) et cosmétiques équipés (demande de Tim, 01/12/2026). */
  app.get('/api/account/achievements', async (req) => {
    const row = await requireAccount(req, false);
    return deps.achievements.overview(row.user.id);
  });

  /** Garde-robe : équipe ou retire un titre et un effet de pseudo débloqués. */
  app.put('/api/account/cosmetics', async (req) => {
    const row = await requireAccount(req, true);
    const body = equipCosmeticsBodySchema.parse(req.body);
    const openRooms = await deps.achievements.equip(row.user.id, body);
    // Les autres joueurs des ROOM ouvertes voient le changement tout de suite.
    for (const roomId of openRooms) await deps.syncRoom(roomId);
    return { ok: true };
  });

  /** Efface l'historique de parties (le compte, le profil et les succès acquis sont conservés). */
  app.delete('/api/account/history', async (req) => {
    const row = await requireAccount(req, true);
    await deps.history.clear(deps.db, row.user.id);
    return { ok: true };
  });

  app.patch('/api/account', async (req) => {
    const row = await requireAccount(req, true);
    const { nickname } = updateProfileBodySchema.parse(req.body);
    await accounts.updateNickname(row.user.id, nickname);
    return { ok: true };
  });

  app.put('/api/account/photo', { bodyLimit: PHOTO_MAX_BYTES }, async (req) => {
    const row = await requireAccount(req, true);
    await accounts.setPhoto(row.user.id, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
    return { ok: true };
  });

  app.put('/api/account/composition', async (req) => {
    const row = await requireAccount(req, true);
    const { items } = compositionBodySchema.parse(req.body);
    await accounts.setComposition(row.user.id, items);
    return { ok: true };
  });

  app.get('/api/account/photo', async (req, reply) => {
    const row = await requireAccount(req, false);
    if (!row.profile.photoData || !row.profile.photoMimeType) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Pas de photo.' });
    }
    return reply
      .header('content-type', row.profile.photoMimeType)
      .header('cache-control', 'private, max-age=3600')
      .header('x-content-type-options', 'nosniff')
      .send(row.profile.photoData);
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await requireAccount(req, true);
    await accounts.logout(req.cookies[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.delete('/api/account', async (req, reply) => {
    const row = await requireAccount(req, true);
    await accounts.deleteAccount(row.user.id);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  /**
   * Applique la photo et les accessoires par défaut du compte au joueur de la ROOM.
   * La copie appartient à la ROOM : elle est purgée avec elle, le profil n'est pas modifié.
   * Lie aussi le joueur au compte, pour enregistrer la partie dans son historique.
   */
  app.post('/api/rooms/:code/players/me/apply-account-profile', async (req) => {
    const row = await requireAccount(req, true);
    const { room, player } = await requirePlayer(deps, req);
    await deps.rooms.linkAccount(player.id, row.user.id);
    let applied = false;
    if (row.profile.photoData) {
      await deps.photos.uploadPhoto(room.id, player.id, row.profile.photoData);
      if (row.profile.composition.length) await deps.photos.setComposition(room.id, player.id, row.profile.composition);
      applied = true;
    }
    await deps.syncRoom(room.id);
    return { ok: true, applied };
  });
}
