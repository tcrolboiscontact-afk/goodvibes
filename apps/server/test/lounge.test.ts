import type { FriendsOverview, LoungeView } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { GoogleAuth, GoogleIdentity } from '../src/accounts/google.js';
import { onlineTracks, userAchievements, userCards, userProfiles, userWallets } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let db: Db;
let closeDb: () => Promise<void>;
let identity: GoogleIdentity;
let clock = Date.parse('2026-12-02T18:00:00Z');

const fakeGoogle: GoogleAuth = {
  start: () => ({ url: 'https://accounts.google.test/auth', state: 'etat', codeVerifier: 'verif' }),
  exchange: async () => identity,
};

const TRACKS = Array.from({ length: 6 }, (_, i) => ({
  id: `t${i}`,
  title: `Titre ${i}`,
  artist: `Artiste ${i}`,
  previewUrl: i === 5 ? null : `https://audio-ssl.itunes.apple.com/preview/${i}.m4a`,
  rarity: ['faceb', 'single', 'hit', 'tube', 'classique', 'legende'][i]!,
}));

beforeEach(async () => {
  clock = Date.parse('2026-12-02T18:00:00Z');
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app } = await buildApp(t.db, testConfig, { google: fakeGoogle, manualTimers: true, now: () => new Date(clock) }));
  await app.ready();
  await db.insert(onlineTracks).values(TRACKS);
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

const call = (u: User, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object, csrf = true) =>
  app.inject({ method, url, cookies: { mc_session: u.session }, headers: csrf ? { 'x-csrf-token': u.csrf } : {}, payload });

async function befriend(a: User, b: User) {
  await call(a, 'POST', '/api/friends/requests', { code: b.code });
  const req = (await call(b, 'GET', '/api/friends')).json<FriendsOverview>().incoming[0]!;
  await call(b, 'POST', `/api/friends/requests/${req.id}/accept`);
}

const give = (u: User, ...ids: string[]) => db.insert(userCards).values(ids.map((trackId) => ({ userId: u.id, trackId })));
const mine = async (u: User) => (await call(u, 'GET', '/api/lounge')).json<LoungeView>();

describe('Ma salle (demande de Tim, 02/12/2026)', () => {
  it('salle par défaut : chambre d’ado offerte, vide, aucun j’aime', async () => {
    const tim = await login('g-tim', 'Tim');
    const v = await mine(tim);
    expect(v).toMatchObject({ decor: 'bedroom', trophies: [], cards: [], ambient: null, likes: 0, mine: true, vip: false, nickname: 'Tim' });
    // Le décor offert apparaît comme possédé dans la boutique.
    expect((await call(tim, 'GET', '/api/account/shop')).json().owned).toContain('decor:bedroom');
  });

  it('poser des cartes : seulement les siennes, une par emplacement, pas deux fois la même', async () => {
    const tim = await login('g-tim', 'Tim');
    await give(tim, 't0', 't4');
    const ok = await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'a', trackId: 't4' }, { slot: 'b', trackId: 't0' }] });
    expect(ok.statusCode).toBe(200);
    const v = ok.json<LoungeView>();
    expect(v.cards.map((c) => [c.slot, c.card.trackId, c.card.rarity])).toEqual([
      ['a', 't4', 'classique'],
      ['b', 't0', 'faceb'],
    ]);
    // Carte non possédée.
    expect((await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'a', trackId: 't1' }] })).statusCode).toBe(404);
    // Même emplacement deux fois, même carte deux fois, emplacement inconnu.
    expect((await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'a', trackId: 't0' }, { slot: 'a', trackId: 't4' }] })).statusCode).toBe(400);
    expect((await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'a', trackId: 't0' }, { slot: 'b', trackId: 't0' }] })).statusCode).toBe(400);
    expect((await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'z', trackId: 't0' }] })).statusCode).toBe(400);
    // Protection CSRF.
    expect((await call(tim, 'PUT', '/api/lounge', { cards: [] }, false)).statusCode).toBe(403);
    expect((await mine(tim)).cards).toHaveLength(2);
  });

  it('emplacements VIP : refusés sans statut, gardés mais cachés quand le statut expire', async () => {
    const tim = await login('g-tim', 'Tim');
    await give(tim, 't3');
    expect((await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'g', trackId: 't3' }] })).statusCode).toBe(403);
    await db
      .update(userProfiles)
      .set({ vipSince: new Date(clock - 1000), vipUntil: new Date(clock + 3_600_000), vipSource: 'admin' })
      .where(eq(userProfiles.userId, tim.id));
    const v = (await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'g', trackId: 't3' }] })).json<LoungeView>();
    expect(v.vip).toBe(true);
    expect(v.cards.map((c) => c.slot)).toEqual(['g']);
    clock += 2 * 3_600_000;
    expect((await mine(tim)).cards).toEqual([]);
  });

  it('décor : il faut le posséder ; achat en boutique puis installation, cartes conservées', async () => {
    const tim = await login('g-tim', 'Tim');
    await give(tim, 't2');
    await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'c', trackId: 't2' }] });
    expect((await call(tim, 'PUT', '/api/lounge', { decor: 'vinyl_shop' })).statusCode).toBe(403);
    expect((await call(tim, 'PUT', '/api/lounge', { decor: 'inconnu' })).statusCode).toBe(400);
    await db.insert(userWallets).values({ userId: tim.id, gold: 1000, diamond: 0 });
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'decor', key: 'vinyl_shop' })).statusCode).toBe(200);
    // Le décor offert ne s'achète pas.
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'decor', key: 'bedroom' })).statusCode).toBe(403);
    const v = (await call(tim, 'PUT', '/api/lounge', { decor: 'vinyl_shop' })).json<LoungeView>();
    expect(v.decor).toBe('vinyl_shop');
    expect(v.cards.map((c) => c.card.trackId)).toEqual(['t2']);
  });

  it('son d’ambiance : une carte possédée avec un extrait ; null pour l’enlever', async () => {
    const tim = await login('g-tim', 'Tim');
    await give(tim, 't1', 't5');
    expect((await call(tim, 'PUT', '/api/lounge', { ambientTrackId: 't0' })).statusCode).toBe(404);
    expect((await call(tim, 'PUT', '/api/lounge', { ambientTrackId: 't5' })).statusCode).toBe(400);
    const v = (await call(tim, 'PUT', '/api/lounge', { ambientTrackId: 't1' })).json<LoungeView>();
    expect(v.ambient).toEqual({ trackId: 't1', title: 'Titre 1', artist: 'Artiste 1' });
    expect((await call(tim, 'PUT', '/api/lounge', { ambientTrackId: null })).json<LoungeView>().ambient).toBeNull();
  });

  it('visite par un ami et j’aime : amis seulement, un par visiteur, retirable', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    const zoe = await login('g-zoe', 'Zoe');
    await give(tim, 't4');
    await call(tim, 'PUT', '/api/lounge', { cards: [{ slot: 'a', trackId: 't4' }], ambientTrackId: 't4' });

    expect((await call(riann, 'GET', `/api/friends/${tim.id}/lounge`)).statusCode).toBe(403);
    expect((await call(riann, 'POST', `/api/friends/${tim.id}/lounge/like`)).statusCode).toBe(403);
    await befriend(tim, riann);
    await befriend(tim, zoe);

    const seen = (await call(riann, 'GET', `/api/friends/${tim.id}/lounge`)).json<LoungeView>();
    expect(seen).toMatchObject({ mine: false, nickname: 'Tim', likes: 0, likedByMe: false, ambient: { trackId: 't4' } });
    expect(seen.cards.map((c) => c.card.trackId)).toEqual(['t4']);

    expect((await call(riann, 'POST', `/api/friends/${tim.id}/lounge/like`)).json()).toEqual({ likes: 1, likedByMe: true });
    // Double clic : toujours un seul j'aime.
    expect((await call(riann, 'POST', `/api/friends/${tim.id}/lounge/like`)).json()).toEqual({ likes: 1, likedByMe: true });
    expect((await call(zoe, 'POST', `/api/friends/${tim.id}/lounge/like`)).json()).toEqual({ likes: 2, likedByMe: true });
    expect((await call(riann, 'POST', `/api/friends/${tim.id}/lounge/like`, undefined, false)).statusCode).toBe(403);
    expect((await call(riann, 'DELETE', `/api/friends/${tim.id}/lounge/like`)).json()).toEqual({ likes: 1, likedByMe: false });
    expect((await mine(tim)).likes).toBe(1);
    // On n'aime pas sa propre salle.
    expect((await call(tim, 'POST', `/api/friends/${tim.id}/lounge/like`)).statusCode).toBe(400);

    // L'ami écoute le son d'ambiance par la route des cartes d'amis (carte possédée vérifiée).
    expect((await call(riann, 'GET', `/api/friends/${tim.id}/cards/t0/audio`)).statusCode).toBe(404);
  });
});

describe('Ma salle : meubles et contenu VIP (étape 4, 02/12/2026)', () => {
  const makeVip = (u: User, hours: number) =>
    db
      .update(userProfiles)
      .set({ vipSince: new Date(clock - 1000), vipUntil: new Date(clock + hours * 3_600_000), vipSource: 'admin' })
      .where(eq(userProfiles.userId, u.id));

  it('plante offerte ; meuble acheté posé au sol ; enseigne au mur seulement', async () => {
    const tim = await login('g-tim', 'Tim');
    expect(Object.values((await mine(tim)).furniture).every((k) => k === null)).toBe(true);
    let v = (await call(tim, 'PUT', '/api/lounge', { furniture: { left: 'plant' } })).json<LoungeView>();
    expect(v.furniture.left).toBe('plant');
    // Pas encore acheté.
    expect((await call(tim, 'PUT', '/api/lounge', { furniture: { right: 'jukebox' } })).statusCode).toBe(403);
    expect((await call(tim, 'PUT', '/api/lounge', { furniture: { right: 'inconnu' } })).statusCode).toBe(400);
    await db.insert(userWallets).values({ userId: tim.id, gold: 5000, diamond: 0 });
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'furniture', key: 'jukebox' })).statusCode).toBe(200);
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'furniture', key: 'neon_heart' })).statusCode).toBe(200);
    // Mauvaise place.
    expect((await call(tim, 'PUT', '/api/lounge', { furniture: { sign: 'jukebox' } })).statusCode).toBe(400);
    expect((await call(tim, 'PUT', '/api/lounge', { furniture: { right: 'neon_heart' } })).statusCode).toBe(400);
    // Le même meuble à deux places : refusé.
    expect((await call(tim, 'PUT', '/api/lounge', { furniture: { right: 'plant' } })).statusCode).toBe(400);
    expect((await call(tim, 'PUT', '/api/lounge', { furniture: { s8: 'plant' } })).statusCode).toBe(400);
    v = (await call(tim, 'PUT', '/api/lounge', { furniture: { right: 'jukebox', sign: 'neon_heart' } })).json<LoungeView>();
    expect(v.furniture).toMatchObject({ left: 'plant', right: 'jukebox', s3: null, sign: 'neon_heart' });
    // Vider une place.
    v = (await call(tim, 'PUT', '/api/lounge', { furniture: { left: null } })).json<LoungeView>();
    expect(v.furniture).toMatchObject({ left: null, right: 'jukebox', sign: 'neon_heart' });
    // Les VIP ne s'achètent pas.
    expect((await call(tim, 'POST', '/api/account/shop/purchase', { kind: 'furniture', key: 'piano_gold' })).statusCode).not.toBe(200);
  });

  it('VIP : décor, meubles exclusifs ; masqués (pas effacés) quand le statut expire', async () => {
    const tim = await login('g-tim', 'Tim');
    expect((await call(tim, 'PUT', '/api/lounge', { decor: 'vip_lounge' })).statusCode).toBe(403);
    expect((await call(tim, 'PUT', '/api/lounge', { furniture: { left: 'piano_gold' } })).statusCode).toBe(403);
    await makeVip(tim, 1);
    const v = (await call(tim, 'PUT', '/api/lounge', { decor: 'vip_lounge', furniture: { left: 'piano_gold', sign: 'neon_vip' } })).json<LoungeView>();
    expect(v).toMatchObject({ decor: 'vip_lounge', furniture: { left: 'piano_gold', right: null, sign: 'neon_vip' } });
    clock += 2 * 3_600_000;
    expect(await mine(tim)).toMatchObject({ decor: 'bedroom', furniture: { left: null, right: null, sign: null } });
    await makeVip(tim, 1);
    expect(await mine(tim)).toMatchObject({ decor: 'vip_lounge', furniture: { left: 'piano_gold', sign: 'neon_vip' } });
  });

  it('un ami voit les meubles', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    await befriend(tim, riann);
    await call(tim, 'PUT', '/api/lounge', { furniture: { right: 'plant' } });
    expect((await call(riann, 'GET', `/api/friends/${tim.id}/lounge`)).json<LoungeView>().furniture.right).toBe('plant');
  });

  it('étagère à trophées : succès obtenus seulement, places VIP pour les VIP (03/12/2026)', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    await befriend(tim, riann);
    expect((await call(tim, 'PUT', '/api/lounge', { trophies: [{ slot: 't1', achievement: 'first_win' }] })).statusCode).toBe(403);
    expect((await call(tim, 'PUT', '/api/lounge', { trophies: [{ slot: 't1', achievement: 'inconnu' }] })).statusCode).toBe(400);
    await db.insert(userAchievements).values([
      { userId: tim.id, achievementKey: 'first_win', unlockedAt: new Date(clock) },
      { userId: tim.id, achievementKey: 'first_game', unlockedAt: new Date(clock) },
    ]);
    // Deux fois le même trophée, deux trophées à la même place : refusés.
    expect((await call(tim, 'PUT', '/api/lounge', { trophies: [{ slot: 't1', achievement: 'first_win' }, { slot: 't2', achievement: 'first_win' }] })).statusCode).toBe(400);
    expect((await call(tim, 'PUT', '/api/lounge', { trophies: [{ slot: 't1', achievement: 'first_win' }, { slot: 't1', achievement: 'first_game' }] })).statusCode).toBe(400);
    expect((await call(tim, 'PUT', '/api/lounge', { trophies: [{ slot: 't6', achievement: 'first_win' }] })).statusCode).toBe(403);
    const v = (await call(tim, 'PUT', '/api/lounge', { trophies: [{ slot: 't1', achievement: 'first_win' }, { slot: 't3', achievement: 'first_game' }] })).json<LoungeView>();
    expect(v.trophies.map((t) => [t.slot, t.achievement, t.shape])).toEqual([
      ['t1', 'first_win', 'cup'],
      ['t3', 'first_game', 'note'],
    ]);
    expect((await call(riann, 'GET', `/api/friends/${tim.id}/lounge`)).json<LoungeView>().trophies).toHaveLength(2);
    // VIP : places t6 et t7, masquées (pas effacées) quand le statut expire.
    await makeVip(tim, 1);
    await call(tim, 'PUT', '/api/lounge', { trophies: [{ slot: 't6', achievement: 'first_win' }] });
    expect((await mine(tim)).trophies.map((t) => t.slot)).toEqual(['t6']);
    clock += 2 * 3_600_000;
    expect((await mine(tim)).trophies).toEqual([]);
  });
});
