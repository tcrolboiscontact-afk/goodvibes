import { ONLINE_RULES, type OnlineStatus } from '@musicover/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AccountService } from '../accounts/accountService.js';
import { SESSION_COOKIE } from '../accounts/accountRoutes.js';
import { userProfiles } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import type { OnlineEngine } from './onlineEngine.js';
import type { OnlineStore } from './onlineStore.js';

export interface OnlineRoutesDeps {
  db: Db;
  accounts: AccountService;
  engine: OnlineEngine;
  store: OnlineStore;
  /** Téléchargement d'un extrait (injectable en test). */
  fetchAudio?: (url: string) => Promise<{ body: Buffer; contentType: string } | null>;
  now?: () => Date;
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

async function defaultFetchAudio(url: string) {
  if (!isAllowedPreviewUrl(url)) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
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
  /** Cache des extraits (5 joueurs écoutent le même) : 40 entrées au plus. */
  const audioCache = new Map<string, Promise<{ body: Buffer; contentType: string } | null>>();

  async function requireUser(req: FastifyRequest) {
    const row = await deps.accounts.fromSession(req.cookies[SESSION_COOKIE]);
    if (!row) throw new DomainError('UNAUTHORIZED', 'Connecte-toi à ton compte pour jouer en ligne.');
    return row;
  }

  app.get('/api/online/status', async (req): Promise<OnlineStatus> => {
    const row = await requireUser(req);
    const [next, size] = await Promise.all([deps.engine.nextGameAt(row.user.id), deps.store.poolSize()]);
    return {
      nextGameAt: next?.toISOString() ?? null,
      poolSize: size,
      poolReady: size >= ONLINE_RULES.rounds,
      serverNow: now().toISOString(),
    };
  });

  app.get('/api/online/audio/:token', async (req, reply) => {
    const row = await requireUser(req);
    const { token } = z.object({ token: z.string().regex(/^[\w-]{10,40}$/) }).parse(req.params);
    const grant = deps.engine.audioGrant(token, row.user.id);
    if (!grant) throw new DomainError('NOT_FOUND', 'Extrait indisponible.');
    let pending = audioCache.get(grant.previewUrl);
    if (!pending) {
      if (audioCache.size >= 40) audioCache.delete(audioCache.keys().next().value!);
      pending = fetchAudio(grant.previewUrl).catch(() => null);
      audioCache.set(grant.previewUrl, pending);
    }
    const file = await pending;
    if (!file) {
      audioCache.delete(grant.previewUrl);
      throw new DomainError('NOT_FOUND', 'Extrait indisponible.');
    }
    reply
      .header('content-type', file.contentType)
      .header('accept-ranges', 'bytes')
      .header('cache-control', 'private, no-store')
      .header('x-content-type-options', 'nosniff');
    const range = parseRange(req.headers.range, file.body.length);
    if (range) {
      return reply
        .code(206)
        .header('content-range', `bytes ${range.start}-${range.end}/${file.body.length}`)
        .send(file.body.subarray(range.start, range.end + 1));
    }
    return reply.send(file.body);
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

  app.get('/api/collection', async (req) => {
    const row = await requireUser(req);
    return deps.store.overview(row.user.id);
  });

  app.get('/api/collection/:key', async (req) => {
    const row = await requireUser(req);
    const { key } = z.object({ key: z.string().min(3).max(140) }).parse(req.params);
    const detail = await deps.store.detail(row.user.id, key);
    if (!detail) throw new DomainError('NOT_FOUND', 'Collection introuvable.');
    return detail;
  });
}
