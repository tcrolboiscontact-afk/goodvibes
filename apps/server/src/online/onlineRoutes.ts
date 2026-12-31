import { ONLINE_RULES, VIP_RULES, type OnlineStatus, type VipGiftStatus } from '@musicover/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AccountService } from '../accounts/accountService.js';
import { SESSION_COOKIE } from '../accounts/accountRoutes.js';
import { userProfiles } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import type { OnlineEngine } from './onlineEngine.js';
import type { VipPerks } from '../accounts/vipPerks.js';
import type { OnlineStore } from './onlineStore.js';

export interface OnlineRoutesDeps {
  db: Db;
  accounts: AccountService;
  engine: OnlineEngine;
  store: OnlineStore;
  /** Téléchargement d'un extrait (injectable en test). */
  /** 'gone' : l'extrait n'existe plus chez Apple (404/410), le morceau est alors désactivé. */
  fetchAudio?: (url: string) => Promise<AudioFile | null | 'gone'>;
  now?: () => Date;
  /** Refuse (403) si les deux comptes ne sont pas amis. */
  requireFriend?: (userId: string, friendId: string) => Promise<void>;
  /** Statut VIP et avantages à usage limité (partie bonus, style, carte offerte). */
  isVip?: (userId: string) => Promise<boolean>;
  vipPerks?: VipPerks;
  /** Demande d'ami vers un compte (joueur croisé en ligne). */
  addFriend?: (userId: string, targetId: string) => Promise<{ status: 'PENDING' | 'ACCEPTED' }>;
}

/** Extraits Apple autorisés (pas de proxy ouvert vers n'importe quelle adresse). */
export function isAllowedPreviewUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (/\.apple\.com$/.test(u.hostname) || /\.mzstatic\.com$/.test(u.hostname));
  } catch {
    return false;
  }
}

type AudioFile = { body: Buffer; contentType: string };

/** Mémoire des extraits limitée par taille (validé par Tim, 03/12/2026) : ~80 Mo sur 512 Mo. */
export const AUDIO_CACHE_MAX_BYTES = 80 * 1024 * 1024;

async function defaultFetchAudio(url: string): Promise<AudioFile | null | 'gone'> {
  if (!isAllowedPreviewUrl(url)) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (res.status === 404 || res.status === 410) return 'gone';
  if (!res.ok) return null;
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > 5 * 1024 * 1024) return null;
  return { body, contentType: res.headers.get('content-type') ?? 'audio/mp4' };
}

/** Lecture d'une plage d'octets (« bytes=a-b ») : indispensable pour Safari sur iPhone. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null {
  const m = header ? /^bytes=(\d*)-(\d*)$/.exec(header.trim()) : null;
  if (!m) return null;
  let start = m[1] ? Number(m[1]) : NaN;
  let end = m[2] ? Number(m[2]) : size - 1;
  if (Number.isNaN(start)) {
    // « bytes=-500 » : les 500 derniers octets.
    start = Math.max(0, size - end);
    end = size - 1;
  }
  if (start > end || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

/**
 * Routes du mode en ligne et de la collection (demande de Tim, 02/12/2026). Compte obligatoire.
 */
export async function registerOnlineRoutes(app: FastifyInstance, deps: OnlineRoutesDeps): Promise<void> {
  const now = deps.now ?? (() => new Date());
  const fetchAudio = deps.fetchAudio ?? defaultFetchAudio;
  /** Cache des extraits (5 joueurs écoutent le même), borné en octets (plus anciens évincés). */
  const audioCache = new Map<string, Promise<AudioFile | null | 'gone'>>();
  const audioSizes = new Map<string, number>();
  let audioBytes = 0;

  function forgetAudio(url: string) {
    audioCache.delete(url);
    audioBytes -= audioSizes.get(url) ?? 0;
    audioSizes.delete(url);
  }

  function rememberSize(url: string, size: number) {
    if (audioCache.has(url) && !audioSizes.has(url)) {
      audioSizes.set(url, size);
      audioBytes += size;
    }
    for (const key of audioCache.keys()) {
      if (audioBytes <= AUDIO_CACHE_MAX_BYTES && audioCache.size <= 400) break;
      if (key !== url) forgetAudio(key);
    }
  }

  async function requireUser(req: FastifyRequest) {
    const row = await deps.accounts.fromSession(req.cookies[SESSION_COOKIE]);
    if (!row) throw new DomainError('UNAUTHORIZED', 'Connecte-toi à ton compte pour jouer en ligne.');
    return row;
  }

  async function sendAudio(req: FastifyRequest, reply: FastifyReply, previewUrl: string, cacheControl = 'private, no-store') {
    let pending = audioCache.get(previewUrl);
    if (!pending) {
      pending = fetchAudio(previewUrl).catch(() => null);
      audioCache.set(previewUrl, pending);
    }
    const file = await pending;
    if (!file || file === 'gone') {
      forgetAudio(previewUrl);
      // Extrait mort : le morceau sort du tirage, remplacé au tirage suivant (Tim, 03/12/2026).
      if (file === 'gone') await deps.store.disablePreview(previewUrl).catch(() => undefined);
      throw new DomainError('NOT_FOUND', 'Extrait indisponible.');
    }
    rememberSize(previewUrl, file.body.length);
    reply
      .header('content-type', file.contentType)
      .header('accept-ranges', 'bytes')
      .header('cache-control', cacheControl)
      .header('x-content-type-options', 'nosniff');
    const range = parseRange(req.headers.range, file.body.length);
    if (range) {
      return reply
        .code(206)
        .header('content-range', `bytes ${range.start}-${range.end}/${file.body.length}`)
        .send(file.body.subarray(range.start, range.end + 1));
    }
    return reply.send(file.body);
  }

  app.get('/api/online/status', async (req): Promise<OnlineStatus> => {
    const row = await requireUser(req);
    const [next, size, cooldownMs, streak, allowance] = await Promise.all([
      deps.engine.nextGameAt(row.user.id),
      deps.store.poolSize(),
      deps.engine.cooldownFor(row.user.id),
      deps.store.streak(row.user.id),
      deps.engine.allowance(row.user.id),
    ]);
    const perks = allowance.vip && deps.vipPerks ? deps.vipPerks : null;
    const vipPerks = perks
      ? {
          dailyGameReadyAt: (await perks.dailyGameReadyAt(row.user.id))?.toISOString() ?? null,
          styleGameAvailable: await perks.styleGameAvailable(row.user.id),
        }
      : null;
    return {
      nextGameAt: next?.toISOString() ?? null,
      poolSize: size,
      poolReady: size >= ONLINE_RULES.rounds,
      serverNow: now().toISOString(),
      cooldownMs,
      invitations: deps.engine.invitationsFor(row.user.id),
      streak,
      ...allowance,
      vipPerks,
    };
  });

  app.post('/api/online/invitations/:id/dismiss', async (req) => {
    const row = await requireUser(req);
    if (req.headers['x-csrf-token'] !== row.session.csrfToken) throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    deps.engine.dismissInvitation(row.user.id, id);
    return { ok: true };
  });

  app.get('/api/online/audio/:token', async (req, reply) => {
    const row = await requireUser(req);
    const { token } = z.object({ token: z.string().regex(/^[\w-]{10,40}$/) }).parse(req.params);
    const grant = deps.engine.audioGrant(token, row.user.id);
    if (!grant) throw new DomainError('NOT_FOUND', 'Extrait indisponible.');
    return sendAudio(req, reply, grant.previewUrl);
  });

  /**
   * Écoute d'une carte de la collection (demande de Tim, 02/12/2026) : seulement une carte
   * possédée ; une silhouette n'a pas d'identifiant côté client, donc rien à demander.
   */
  app.get('/api/collection/cards/:trackId/audio', async (req, reply) => {
    const row = await requireUser(req);
    const { trackId } = z.object({ trackId: z.string().min(1).max(40) }).parse(req.params);
    const previewUrl = await deps.store.ownedPreview(row.user.id, trackId);
    if (!previewUrl) throw new DomainError('NOT_FOUND', 'Extrait indisponible.');
    // Réécoute d'une carte : l'extrait (environ 1 Mo) reste une journée sur l'appareil.
    return sendAudio(req, reply, previewUrl, 'private, max-age=86400');
  });

  /**
   * Ajouter en ami un joueur croisé en ligne (demande de Tim, 02/12/2026), depuis l'écran de fin :
   * seulement s'il était dans une de mes parties des dernières 24 h (vérifié en base), sans
   * jamais exposer son code ami.
   */
  app.post('/api/online/players/:userId/friend', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const row = await requireUser(req);
    if (req.headers['x-csrf-token'] !== row.session.csrfToken) throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.params);
    if (!deps.addFriend) throw new DomainError('NOT_FOUND', 'Joueur introuvable.');
    if (userId === row.user.id || !(await deps.store.playedTogether(row.user.id, userId, new Date(now().getTime() - 86_400_000)))) {
      throw new DomainError('NOT_FOUND', 'Joueur introuvable.');
    }
    return deps.addFriend(row.user.id, userId);
  });

  /** Photo d'un adversaire : seulement entre joueurs de la même partie en ligne. */
  app.get('/api/online/players/:userId/photo', async (req, reply) => {
    const row = await requireUser(req);
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.params);
    if (userId !== row.user.id && !deps.engine.sameRoom(row.user.id, userId)) throw new DomainError('NOT_FOUND', 'Pas de photo.');
    const [p] = await deps.db
      .select({ data: userProfiles.photoData, mime: userProfiles.photoMimeType })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);
    if (!p?.data || !p.mime) throw new DomainError('NOT_FOUND', 'Pas de photo.');
    return reply.header('content-type', p.mime).header('cache-control', 'private, max-age=600').header('x-content-type-options', 'nosniff').send(p.data);
  });

  app.get('/api/collection/victory-track', async (req) => {
    const row = await requireUser(req);
    return { victoryTrackId: (await deps.store.victoryTrack(row.user.id))?.trackId ?? null };
  });

  /** Musique de victoire (demande de Tim, 02/12/2026) : une carte possédée, ou null pour retirer. */
  app.put('/api/collection/victory-track', async (req) => {
    const row = await requireUser(req);
    if (req.headers['x-csrf-token'] !== row.session.csrfToken) throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    const { trackId } = z.object({ trackId: z.string().min(1).max(40).nullable() }).strict().parse(req.body);
    await deps.store.setVictoryTrack(row.user.id, trackId);
    return { victoryTrackId: trackId };
  });

  /**
   * Collection de cartes d'un ami, en lecture seule (demande de Tim, 02/12/2026) : seulement entre
   * amis ; mêmes données que sa propre collection (silhouettes sans indice pour les cartes manquantes).
   */
  async function requireFriendOf(req: FastifyRequest): Promise<string> {
    const row = await requireUser(req);
    const { userId } = z.object({ userId: z.string().uuid() }).parse(req.params);
    if (!deps.requireFriend) throw new DomainError('FORBIDDEN', 'Réservé à tes amis.');
    await deps.requireFriend(row.user.id, userId);
    return userId;
  }

  app.get('/api/friends/:userId/cards', async (req) => {
    const friendId = await requireFriendOf(req);
    return deps.store.overview(friendId);
  });

  app.get('/api/friends/:userId/cards/collections/:key', async (req) => {
    const friendId = await requireFriendOf(req);
    const { key } = z.object({ key: z.string().min(3).max(140) }).parse({ key: (req.params as { key?: string }).key });
    const detail = await deps.store.detail(friendId, key);
    if (!detail) throw new DomainError('NOT_FOUND', 'Collection introuvable.');
    return detail;
  });

  /** Écoute d'une carte d'un ami : seulement une carte qu'il possède. */
  app.get('/api/friends/:userId/cards/:trackId/audio', async (req, reply) => {
    const friendId = await requireFriendOf(req);
    const { trackId } = z.object({ trackId: z.string().min(1).max(40) }).parse({ trackId: (req.params as { trackId?: string }).trackId });
    const previewUrl = await deps.store.ownedPreview(friendId, trackId);
    if (!previewUrl) throw new DomainError('NOT_FOUND', 'Extrait indisponible.');
    return sendAudio(req, reply, previewUrl);
  });

  app.get('/api/collection', async (req) => {
    const row = await requireUser(req);
    return deps.store.overview(row.user.id);
  });

  app.get('/api/collection/:key', async (req) => {
    const row = await requireUser(req);
    const { key } = z.object({ key: z.string().min(3).max(140) }).parse(req.params);
    const vip = !!(await deps.isVip?.(row.user.id));
    const detail = await deps.store.detail(row.user.id, key, vip);
    if (!detail) throw new DomainError('NOT_FOUND', 'Collection introuvable.');
    return { ...detail, vipGift: vip ? await giftStatus(row.user.id, detail) : null };
  });

  async function giftStatus(userId: string, d: { owned: number; total: number; completed: boolean }): Promise<VipGiftStatus> {
    return {
      available: !!(await deps.vipPerks?.monthlyCardAvailable(userId)),
      eligible: !d.completed && d.owned < d.total && (d.owned / d.total) * 100 >= VIP_RULES.giftMinOwnedPct,
      minOwnedPct: VIP_RULES.giftMinOwnedPct,
    };
  }

  /**
   * Carte offerte du mois (VIP, demande de Tim du 02/12/2026) : une carte manquante, au choix, d'une
   * collection possédée à 80 % au moins. Une par mois (heure de Paris), vérifiée par le serveur.
   */
  app.post('/api/collection/:key/gift', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const row = await requireUser(req);
    if (req.headers['x-csrf-token'] !== row.session.csrfToken) throw new DomainError('FORBIDDEN', 'Requête refusée (protection CSRF).');
    const { key } = z.object({ key: z.string().min(3).max(140) }).parse(req.params);
    const { slot } = z.object({ slot: z.number().int().min(0).max(10_000) }).strict().parse(req.body);
    if (!deps.vipPerks || !(await deps.isVip?.(row.user.id))) throw new DomainError('FORBIDDEN', 'Réservé aux VIP.');
    const missing = await deps.store.missingAt(row.user.id, key, slot);
    if (!missing) throw new DomainError('NOT_FOUND', 'Carte introuvable ou déjà à toi.');
    if (missing.ownedPct < VIP_RULES.giftMinOwnedPct) {
      throw new DomainError('FORBIDDEN', `Possède au moins ${VIP_RULES.giftMinOwnedPct} % de la collection pour choisir ta carte offerte.`);
    }
    const ref = `${key}#${slot}`;
    if (!(await deps.vipPerks.use(row.user.id, 'monthly_card', ref))) throw new DomainError('CONFLICT', 'Carte offerte déjà utilisée ce mois-ci.');
    try {
      const granted = await deps.store.grantCard(row.user.id, missing.track, `gift:${ref}`.slice(0, 120));
      return { card: deps.store.toCardView(missing.track), completed: granted.completed.map((c) => c.name) };
    } catch (err) {
      await deps.vipPerks.cancel(row.user.id, 'monthly_card', ref);
      throw err;
    }
  });
}
