import type { SessionResponse } from '@musicover/shared';
import { generateKeyPairSync, verify } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { AppleMusicCatalog } from '../src/apple-music/catalog.js';
import { createTestDb, testConfig } from './helpers.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const dir = mkdtempSync(join(tmpdir(), 'musicover-key-'));
const keyPath = join(dir, 'AuthKey_TEST.p8');
writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }));

/** Catalogue factice en mode apple-music (aucun appel réseau). */
const fakeAppleCatalog: AppleMusicCatalog = { mode: 'apple-music', search: async () => [], getSong: async () => null };

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

async function start(apple: boolean) {
  const t = await createTestDb();
  const { app } = await buildApp(
    t.db,
    {
      ...testConfig,
      music: apple
        ? { musicSource: 'apple-music', apple: { teamId: 'TEAM123', keyId: 'KEY456', privateKeyPath: keyPath } }
        : { musicSource: 'demo' },
    },
    apple ? { catalog: fakeAppleCatalog } : {},
  );
  await app.ready();
  cleanups.push(async () => {
    await app.close();
    await t.close();
  });
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'MDJ' } })).json<SessionResponse>();
  const guest = (
    await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/players`, payload: { nickname: 'Invité' } })
  ).json<SessionResponse>();
  const get = (s: SessionResponse) =>
    app.inject({
      method: 'GET',
      url: `/api/rooms/${host.room.code}/apple-music/developer-token`,
      headers: { authorization: `Bearer ${s.playerId}.${s.token}` },
    });
  return { app, host, guest, get };
}

describe('jeton MusicKit pour le MDJ (phase 4)', () => {
  it('indisponible sans identifiants Apple', async () => {
    const { app, host, get } = await start(false);
    expect((await get(host)).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/config' })).json().musicKit).toBe(false);
  });

  it('réservé au MDJ ; jeton ES256 valide et de courte durée ; la clé privée ne sort pas', async () => {
    const { app, host, guest, get } = await start(true);
    expect((await app.inject({ method: 'GET', url: '/api/config' })).json().musicKit).toBe(true);
    expect((await get(guest)).statusCode).toBe(403);
    const res = await get(host);
    expect(res.statusCode).toBe(200);
    const { token, expiresAt } = res.json<{ token: string; expiresAt: string }>();
    const [h, p, s] = token.split('.');
    const payload = JSON.parse(Buffer.from(p!, 'base64url').toString()) as { iss: string; exp: number; iat: number };
    expect(payload.iss).toBe('TEAM123');
    expect(payload.exp - payload.iat).toBe(2 * 3600);
    expect(new Date(expiresAt).getTime()).toBe(payload.exp * 1000);
    expect(
      verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s!, 'base64url')),
    ).toBe(true);
    expect(res.body).not.toContain('PRIVATE KEY');
  });
});
