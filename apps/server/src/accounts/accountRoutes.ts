import {
  PHOTO_MAX_BYTES,
  addPasswordBodySchema,
  changePasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  addFriendBodySchema,
  compositionBodySchema,
  inviteFriendBodySchema,
  equipCosmeticsBodySchema,
  purchaseBodySchema,
  isValidRoomCode,
  normalizeRoomCode,
  updateProfileBodySchema,
  encodeAvatar,
  type OnlineInvitation,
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
import type { FriendService } from './friendService.js';
import { profileAvatar, showsAvatar } from './avatar.js';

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
  friends: FriendService;
  /** Invitations d'amis dans une partie en ligne (en mémoire, moteur en ligne). */
  onlineInvitations?: (userId: string) => OnlineInvitation[];
  /** Invitation dans une ROOM envoyée : notification du destinataire. */
  onRoomInvite?: (toUserId: string, fromNickname: string) => void;
}

/**
 * Comptes (VALIDÉ 30/11/2026) : connexion Google, profil par défaut, suppression.
 * Comptes sans Google (02/12/2026) : identifiant + mot de passe, liaison Google dans les deux sens.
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
    // Présence vue par les amis (mise à jour limitée côté service).
    await deps.friends.touch(row.user.id, row.user.lastSeenAt);
    return row;
  }

  const uuidParam = (req: FastifyRequest, key: string) => z.string().uuid().parse((req.params as Record<string, unknown>)[key]);

  /** google : bouton Google ; password : comptes sans Google (toujours disponibles). */
  app.get('/api/auth/config', async () => ({ google: deps.google !== null, password: true }));

  /**
   * Formulaires identifiant + mot de passe : JSON obligatoire. Un formulaire HTML d'un autre site
   * ne peut pas envoyer de JSON sans requête préalable CORS (refusée) : pas de connexion forcée.
   */
  function requireJson(req: FastifyRequest) {
    if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
      throw new DomainError('VALIDATION', 'Requête invalide.');
    }
  }

  async function openSession(reply: FastifyReply, userId: string) {
    const session = await accounts.createSession(userId);
    reply.setCookie(SESSION_COOKIE, session.token, { ...cookieBase, expires: session.expiresAt });
  }

  /** Création de compte sans Google (demande de Tim, 02/12/2026). */
  app.post('/api/auth/register', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    requireJson(req);
    const { username, password } = registerBodySchema.parse(req.body);
    const user = await accounts.register(username, password);
    await openSession(reply, user.id);
    return { ok: true };
  });

  /** Connexion sans Google. Limite par adresse IP (ici) et par compte (blocage après 10 échecs). */
  app.post('/api/auth/login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    requireJson(req);
    const { username, password } = loginBodySchema.parse(req.body);
    const user = await accounts.loginWithPassword(username, password);
    await openSession(reply, user.id);
    return { ok: true };
  });

  /** Compte Google : ajoute un identifiant et un mot de passe (pour se connecter sans Google). */
  app.post('/api/account/password', { config: authLimit }, async (req) => {
    const row = await requireAccount(req, true);
    const { username, password } = addPasswordBodySchema.parse(req.body);
    await accounts.addPassword(row.user.id, username, password);
    return { ok: true };
  });

  /** Change le mot de passe ; les autres appareils sont déconnectés. */
  app.put('/api/account/password', { config: authLimit }, async (req) => {
    const row = await requireAccount(req, true);
    const { currentPassword, newPassword } = changePasswordBodySchema.parse(req.body);
    await accounts.changePassword(row.user.id, row.session.id, currentPassword, newPassword);
    return { ok: true };
  });

  /** Délie le compte Google (seulement si un mot de passe existe). */
  app.delete('/api/account/google', async (req) => {
    const row = await requireAccount(req, true);
    await accounts.unlinkGoogle(row.user.id);
    return { ok: true };
  });

  /**
   * ?room=CODE : connexion lancée depuis une invitation (QR code / lien) ; après Google, le
   * joueur revient sur /r/CODE. Seul un code de ROOM valide est accepté (pas de redirection ouverte).
   */
  app.get('/api/auth/google', { config: authLimit }, async (req, reply) => {
    if (!deps.google) throw new DomainError('NOT_FOUND', 'Connexion Google non configurée.');
    const rawRoom = (req.query as { room?: unknown }).room;
    const room = typeof rawRoom === 'string' ? normalizeRoomCode(rawRoom) : '';
    // ?lier=1 : lier Google au compte connecté (Mon compte). Le compte est revérifié au retour.
    const link = (req.query as { lier?: unknown }).lier === '1';
    let linkUserId = '';
    if (link) {
      const row = await current(req);
      if (!row) return reply.redirect('/compte?erreur=connexion');
      linkUserId = row.user.id;
    }
    const { url, state, codeVerifier } = deps.google.start();
    const value = [state, codeVerifier, isValidRoomCode(room) ? room : '', linkUserId].join('.').replace(/\.+$/, '');
    reply.setCookie(OAUTH_COOKIE, value, { ...cookieBase, path: '/api/auth', maxAge: 600 });
    return reply.redirect(url);
  });

  app.get('/api/auth/google/callback', { config: authLimit }, async (req, reply: FastifyReply) => {
    const stored = req.cookies[OAUTH_COOKIE];
    const [state, verifier, rawRoom, rawLink] = stored?.split('.') ?? [];
    const linkUserId = rawLink && z.string().uuid().safeParse(rawLink).success ? rawLink : null;
    const room = rawRoom && isValidRoomCode(rawRoom) ? rawRoom : null;
    const fail = (reason = 'connexion') =>
      reply
        .clearCookie(OAUTH_COOKIE, { path: '/api/auth' })
        .redirect(room ? `/r/${room}?erreur=${reason}` : linkUserId ? `/compte?onglet=compte&erreur=${reason}` : `/compte?erreur=${reason}`);
    if (!deps.google) return fail();
    const q = z.object({ code: z.string().min(1).max(2000), state: z.string().min(1).max(200) }).safeParse(req.query);
    if (!q.success || !state || !verifier || state !== q.data.state) return fail();
    if (linkUserId) {
      // Liaison : la session doit toujours être celle du compte qui a lancé la liaison.
      const row = await current(req);
      if (!row || row.user.id !== linkUserId) return fail('liaison');
      try {
        const identity = await deps.google.exchange(q.data.code, verifier);
        await accounts.linkGoogle(row.user.id, identity);
      } catch (err) {
        return fail(err instanceof DomainError && err.code === 'CONFLICT' ? 'google-deja-utilise' : 'liaison');
      }
      reply.clearCookie(OAUTH_COOKIE, { path: '/api/auth' });
      return reply.redirect('/compte?onglet=compte&google=lie');
    }
    try {
      const identity = await deps.google.exchange(q.data.code, verifier);
      const user = await accounts.upsertFromGoogle(identity);
      reply.clearCookie(OAUTH_COOKIE, { path: '/api/auth' });
      await openSession(reply, user.id);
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

  /** Boutique : porte-monnaie, cosmétiques possédés et équipés (demande de Tim, 01/12/2026). */
  app.get('/api/account/shop', async (req) => {
    const row = await requireAccount(req, false);
    return deps.achievements.shop(row.user.id);
  });

  /** Achat d'un cosmétique : le serveur fixe le prix et débite. Le client n'envoie que la clé. */
  app.post('/api/account/shop/purchase', { config: authLimit }, async (req) => {
    const row = await requireAccount(req, true);
    const body = purchaseBodySchema.parse(req.body);
    return deps.achievements.purchase(row.user.id, body);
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
    const photo = await accounts.photoOf(row.user.id);
    if (!photo) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Pas de photo.' });
    }
    return reply
      .header('content-type', photo.mime)
      .header('cache-control', 'private, max-age=3600')
      .header('x-content-type-options', 'nosniff')
      .send(photo.data);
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
    await deps.friends.clearInvitations(row.user.id, room.id);
    // Avatar du compte : montré à la place de la photo si le joueur l'a choisi ou n'a pas de photo
    // (photo facultative depuis le 02/12/2026) : le profil est donc toujours appliqué.
    await deps.rooms.setAvatar(player.id, encodeAvatar(profileAvatar(row.profile)));
    const photo = showsAvatar(row.profile) ? null : await accounts.photoOf(row.user.id);
    if (photo) {
      await deps.photos.uploadPhoto(room.id, player.id, photo.data);
      if (row.profile.composition.length) await deps.photos.setComposition(room.id, player.id, row.profile.composition);
    }
    const applied = true;
    await deps.syncRoom(room.id);
    return { ok: true, applied };
  });
  // ---------- Amis (demande de Tim, 01/12/2026) ----------

  /** Liste d'amis, demandes, invitations reçues. Sert aussi de signal de présence (toutes les 30 s). */
  app.get('/api/friends', async (req) => {
    const row = await requireAccount(req, false);
    const overview = await deps.friends.overview(row.user.id);
    return { ...overview, onlineInvitations: deps.onlineInvitations?.(row.user.id) ?? [] };
  });

  app.post('/api/friends/requests', { config: authLimit }, async (req) => {
    const row = await requireAccount(req, true);
    const { code } = addFriendBodySchema.parse(req.body);
    return deps.friends.addByCode(row.user.id, code);
  });

  app.post('/api/friends/requests/:id/accept', async (req) => {
    const row = await requireAccount(req, true);
    await deps.friends.accept(row.user.id, uuidParam(req, 'id'));
    return { ok: true };
  });

  app.delete('/api/friends/requests/:id', async (req) => {
    const row = await requireAccount(req, true);
    await deps.friends.dropRequest(row.user.id, uuidParam(req, 'id'));
    return { ok: true };
  });

  app.delete('/api/friends/invitations/:id', async (req) => {
    const row = await requireAccount(req, true);
    await deps.friends.dismissInvitation(row.user.id, uuidParam(req, 'id'));
    return { ok: true };
  });

  app.get('/api/friends/:userId', async (req) => {
    const row = await requireAccount(req, false);
    return deps.friends.profile(row.user.id, uuidParam(req, 'userId'));
  });

  app.get('/api/friends/:userId/photo', async (req, reply) => {
    const row = await requireAccount(req, false);
    const p = await deps.friends.photo(row.user.id, uuidParam(req, 'userId'));
    if (!p?.data || !p.mime) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Pas de photo.' });
    return reply
      .header('content-type', p.mime)
      .header('cache-control', 'private, max-age=3600')
      .header('x-content-type-options', 'nosniff')
      .send(p.data);
  });

  app.delete('/api/friends/:userId', async (req) => {
    const row = await requireAccount(req, true);
    await deps.friends.remove(row.user.id, uuidParam(req, 'userId'));
    return { ok: true };
  });

  /** Inviter un ami dans la ROOM où l'on joue (inscriptions ouvertes). */
  app.post('/api/rooms/:code/invitations', { config: authLimit }, async (req) => {
    const row = await requireAccount(req, true);
    const { room } = await requirePlayer(deps, req);
    const { userId } = inviteFriendBodySchema.parse(req.body);
    await deps.friends.invite(row.user.id, room.id, userId);
    deps.onRoomInvite?.(userId, row.profile.nickname);
    return { ok: true };
  });

  app.get('/api/rooms/:code/invitations', async (req) => {
    const row = await requireAccount(req, false);
    const { room } = await requirePlayer(deps, req);
    return { invited: await deps.friends.invitedIn(row.user.id, room.id) };
  });
}
