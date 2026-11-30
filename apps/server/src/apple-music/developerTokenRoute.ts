import { createPrivateKey, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { DomainError } from '../errors.js';
import { requirePlayer, type HttpDeps } from '../http/deps.js';
import { createDeveloperToken, type AppleMusicCredentials } from './appleMusicApi.js';

/** Durée de vie du jeton remis au navigateur du MDJ (courte : usage limité à MusicKit JS). */
export const CLIENT_TOKEN_TTL_SEC = 2 * 3600;

/**
 * Jeton développeur pour MusicKit JS sur l'appareil du MDJ (phase 4, développement).
 * Disponible uniquement si les identifiants Apple sont configurés ; réservé au MDJ.
 * La clé privée reste sur le serveur : seul le JWT signé, de courte durée, est transmis.
 */
export async function registerDeveloperTokenRoute(
  app: FastifyInstance,
  deps: HttpDeps,
  creds: AppleMusicCredentials | undefined,
  now: () => number = Date.now,
): Promise<void> {
  let key: KeyObject | null = null;
  app.get('/api/rooms/:code/apple-music/developer-token', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    if (room.hostPlayerId !== player.id) throw new DomainError('FORBIDDEN', 'Réservé au MDJ.');
    if (!creds) throw new DomainError('NOT_FOUND', 'Apple Music n’est pas configuré sur ce serveur.');
    key ??= createPrivateKey(readFileSync(creds.privateKeyPath));
    const nowSec = Math.floor(now() / 1000);
    return {
      token: createDeveloperToken({ teamId: creds.teamId, keyId: creds.keyId, privateKey: key }, nowSec, CLIENT_TOKEN_TTL_SEC),
      expiresAt: new Date((nowSec + CLIENT_TOKEN_TTL_SEC) * 1000).toISOString(),
    };
  });
}
