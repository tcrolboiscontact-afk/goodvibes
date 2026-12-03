import { DEFAULT_AVATAR, avatarUrl, encodeAvatar, type AvatarState, type FriendsOverview, type LoungeView } from '@musicover/shared';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { GoogleAuth, GoogleIdentity } from '../src/accounts/google.js';
import { userCosmetics, userProfiles, userWallets } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let db: Db;
let closeDb: () => Promise<void>;
let identity: GoogleIdentity;
const clock = Date.parse('2026-12-02T18:00:00Z');

const fakeGoogle: GoogleAuth = {
  start: () => ({ url: 'https://accounts.google.test/auth', state: 'etat', codeVerifier: 'verif' }),
  exchange: async () => identity,
};

beforeEach(async () => {
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app } = await buildApp(t.db, testConfig, { google: fakeGoogle, manualTimers: true, now: () => new Date(clock) }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

interface User {
  session: string;
  csrf: string;
  code: string;
  id: string;
}

async function login(sub: string, name: string): Promise<User> {
  identity = { sub, email: `${sub}@example.test`, name };
  const start = await app.inject({ method: 'GET', url: '/api/auth/google' });
  const oauth = start.cookies.find((c) => c.name === 'mc_oauth')!.value;
  const cb = await app.inject({ method: 'GET', url: '/api/auth/google/callback?code=x&state=etat', cookies: { mc_oauth: oauth } });
  const session = cb.cookies.find((c) => c.name === 'mc_session')!.value;
  const me = (await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } })).json();
  const [p] = await db.select({ id: userProfiles.userId }).from(userProfiles).where(eq(userProfiles.nickname, name));
  return { session, csrf: me.csrfToken, code: me.account.friendCode, id: p!.id };
}

const call = (u: User, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object | Buffer, headers: Record<string, string> = {}) =>
  app.inject({ method, url, cookies: { mc_session: u.session }, headers: { 'x-csrf-token': u.csrf, ...headers }, payload });

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('avatar en couches (demande de Tim, 02/12/2026)', () => {
  it('image publique composée depuis le code (WebP), mise en cache ; code invalide refusé', async () => {
    const r = await app.inject({ method: 'GET', url: avatarUrl(DEFAULT_AVATAR) });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('image/webp');
    expect(r.headers['cache-control']).toContain('immutable');
    const head = await sharp(r.rawPayload).metadata();
    expect([head.format, head.width, head.height]).toEqual(['webp', 256, 256]);
    expect(r.rawPayload.length).toBeLessThan(40_000);
    const full = await app.inject({ method: 'GET', url: avatarUrl({ ...DEFAULT_AVATAR, hair: 'hair_17', headwear: 'hat_01' }, 'full') });
    const meta = await sharp(full.rawPayload).metadata();
    expect([meta.width, meta.height, meta.hasAlpha]).toEqual([320, 480, true]);
    expect((await app.inject({ method: 'GET', url: '/api/avatar/n.importe.quoi.webp' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/avatar/${encodeAvatar(DEFAULT_AVATAR)}.png` })).statusCode).toBe(404);
    // Anciennes adresses SVG (avant le 03/12/2026) : redirigées vers l'image illustrée.
    const old = await app.inject({ method: 'GET', url: '/api/avatar/skin_2.smile.short.1.tee.-.-.-.svg' });
    expect(old.statusCode).toBe(301);
    expect(old.headers.location).toBe(avatarUrl({ ...DEFAULT_AVATAR, top: 'top_06', bottom: 'bot_03' }));
  });

  it('ancien avatar enregistré et pièces achetées avant le 03/12/2026 : convertis', async () => {
    const tim = await login('g-tim', 'Tim');
    await db.update(userProfiles).set({ avatar: { body: 'skin_4', face: 'grin', hair: 'mohawk', hairColor: 3, outfit: 'jacket', jewelry: null, glasses: 'shades', headwear: null } }).where(eq(userProfiles.userId, tim.id));
    await db.insert(userCosmetics).values([
      { userId: tim.id, kind: 'avatar', key: 'jacket' },
      { userId: tim.id, kind: 'avatar', key: 'mohawk' },
      { userId: tim.id, kind: 'avatar', key: 'shades' },
    ]);
    const state = (await call(tim, 'GET', '/api/account/avatar')).json<AvatarState>();
    expect(state.avatar).toEqual({ ...DEFAULT_AVATAR, body: 'skin_4', hair: 'hair_28', hairColor: 3, top: 'top_15', bottom: 'bot_11', face: 'face_02' });
    expect((await call(tim, 'PUT', '/api/account/avatar', { avatar: state.avatar })).statusCode).toBe(200);
  });

  it('sans photo, le compte montre son avatar ; pièces : seulement celles possédées (achat possible)', async () => {
    const tim = await login('g-tim', 'Tim');
    const me = (await call(tim, 'GET', '/api/account')).json().account;
    expect(me.pictureUrl).toBe(avatarUrl(DEFAULT_AVATAR));
    expect((await call(tim, 'GET', '/api/account/avatar')).json<AvatarState>()).toEqual({ avatar: DEFAULT_AVATAR, picture: 'photo', hasPhoto: false });

    const wanted = { ...DEFAULT_AVATAR, hair: 'hair_24', hairColor: 9, face: 'face_02' };
    expect((await call(tim, 'PUT', '/api/account/avatar', { avatar: wanted })).statusCode).toBe(403);
    expect((await call(tim, 'PUT', '/api/account/avatar', { avatar: { ...wanted, face: 'top_05' } })).statusCode).toBe(400);
    expect((await call(tim, 'PUT', '/api/account/avatar', { avatar: wanted }, { 'x-csrf-token': 'faux' })).statusCode).toBe(403);
    await db.insert(userWallets).values({ userId: tim.id, gold: 2000, diamond: 0 });
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'avatar', key: 'face_02' })).statusCode).toBe(200);
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'avatar', key: 'hair_24' })).statusCode).toBe(200);
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'avatar', key: 'skin_3' })).statusCode).toBe(403);
    const saved = (await call(tim, 'PUT', '/api/account/avatar', { avatar: wanted })).json<AvatarState>();
    expect(saved.avatar).toEqual(wanted);
    expect((await call(tim, 'GET', '/api/account')).json().account.pictureUrl).toBe(avatarUrl(wanted));
  });

  it('photo ou avatar, au choix : ce que voient les amis et la salle', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    await call(tim, 'POST', '/api/friends/requests', { code: riann.code });
    const req = (await call(riann, 'GET', '/api/friends')).json<FriendsOverview>().incoming[0]!;
    await call(riann, 'POST', `/api/friends/requests/${req.id}/accept`);
    await call(tim, 'PUT', '/api/account/photo', PNG, { 'content-type': 'image/png' });

    const seen = async () => (await call(riann, 'GET', '/api/friends')).json<FriendsOverview>().friends[0]!.photoUrl;
    expect(await seen()).toMatch(new RegExp(`^/api/friends/${tim.id}/photo`));
    expect((await call(tim, 'PUT', '/api/account/avatar', { picture: 'avatar' })).json<AvatarState>()).toMatchObject({ picture: 'avatar', hasPhoto: true });
    expect(await seen()).toBe(avatarUrl(DEFAULT_AVATAR));
    expect((await call(tim, 'PUT', '/api/account/avatar', { picture: 'cadre' })).statusCode).toBe(400);

    // Dans sa salle, l'avatar en pied.
    const lounge = (await call(riann, 'GET', `/api/friends/${tim.id}/lounge`)).json<LoungeView>();
    expect(lounge.avatarUrl).toBe(avatarUrl(DEFAULT_AVATAR, 'full'));
  });

  it('ROOM entre amis : l’avatar du compte remplace la photo absente', async () => {
    const tim = await login('g-tim', 'Tim');
    await call(tim, 'PUT', '/api/account/avatar', { avatar: { ...DEFAULT_AVATAR, hair: 'hair_17', hairColor: 4 } });
    const created = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Tim' } })).json();
    const auth = { authorization: `Bearer ${created.playerId}.${created.token}` };
    const applied = await call(tim, 'POST', `/api/rooms/${created.room.code}/players/me/apply-account-profile`, undefined, auth);
    expect(applied.json()).toEqual({ ok: true, applied: true });
    // Un autre joueur arrive : il voit l'avatar de Tim.
    const other = (await app.inject({ method: 'POST', url: `/api/rooms/${created.room.code}/players`, payload: { nickname: 'Zoe' } })).json();
    const timSeen = other.room.players.find((p: { nickname: string }) => p.nickname === 'Tim');
    expect(timSeen.photoUrl).toBe(avatarUrl({ ...DEFAULT_AVATAR, hair: 'hair_17', hairColor: 4 }));
  });
});
