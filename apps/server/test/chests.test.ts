import { NO_COSMETICS, type ChestOpenResult, type ChestsState, type RandomInt } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAccountService } from '../src/accounts/accountService.js';
import { readWallet } from '../src/accounts/wallet.js';
import { buildApp, type BuiltApp } from '../src/app.js';
import { onlineTracks, userCards, userChests, userCosmetics } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { OnlineUser } from '../src/online/onlineEngine.js';
import { createTestDb, testConfig } from './helpers.js';

let db: Db;
let closeDb: () => Promise<void>;
let built: BuiltApp;
let app: FastifyInstance;
let clock = new Date('2026-12-02T10:00:00Z');
let counter = 0;
/** Aléa des tests : tournant par défaut, remplaçable pour forcer un tirage. */
let rnd: RandomInt = (n) => counter++ % n;

const TRACKS = Array.from({ length: 12 }, (_, i) => ({
  id: `t${i}`,
  title: ['Soleil', 'Montagne', 'Riviere', 'Papillon', 'Horizon', 'Tempete', 'Lumiere', 'Cascade', 'Volcan', 'Galaxie', 'Boussole', 'Mirage'][i]!,
  artist: `Artiste ${i}`,
  artistId: `a${i}`,
  album: 'Album',
  albumId: `al${i}`,
  previewUrl: `https://audio-ssl.itunes.apple.com/preview/${i}.m4a`,
  deezerRank: 500_000,
  rarity: 'single',
}));

type User = OnlineUser & { session: string; csrf: string };

async function makeUser(n: number): Promise<User> {
  const accounts = createAccountService(db);
  const u = await accounts.upsertFromGoogle({ sub: `sub-${n}`, email: null, name: `Joueur${n}` });
  const s = await accounts.createSession(u.id);
  const me = (await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: s.token } })).json();
  return { userId: u.id, nickname: `Joueur${n}`, photoUrl: null, composition: [], ...NO_COSMETICS, tester: false, session: s.token, csrf: me.csrfToken };
}

const call = (u: User, method: 'GET' | 'POST', url: string, csrf = true) =>
  app.inject({ method, url, cookies: { mc_session: u.session }, headers: csrf ? { 'x-csrf-token': u.csrf } : {} });

const tick = async (ms: number) => {
  clock = new Date(clock.getTime() + ms);
  await built.online.engine.tick();
};

async function findCurrent(userId: string): Promise<void> {
  for (const t of TRACKS) {
    const res = await built.online.engine.guess(userId, t.title);
    if (res.ok && res.correct) return;
  }
}

/** Partie complète : `a` trouve tout, `b` (s'il est là) les 3 premiers morceaux. */
async function play(a: User, b?: User) {
  await built.online.engine.search(a);
  if (b) await built.online.engine.search(b);
  await tick(30_000);
  await tick(5_000);
  for (let round = 1; round <= 8; round++) {
    await tick(2_000);
    await findCurrent(a.userId);
    if (b && round <= 3) await findCurrent(b.userId);
    await tick(30_000);
    await tick(8_000);
  }
  expect(built.online.engine.roomCount()).toBe(0);
}

const chestsOf = async (u: User) => (await call(u, 'GET', '/api/account/chests')).json<ChestsState>();

beforeEach(async () => {
  clock = new Date('2026-12-02T10:00:00Z');
  counter = 0;
  rnd = (n) => counter++ % n;
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  built = await buildApp(t.db, { ...testConfig, music: { musicSource: 'itunes' } }, {
    manualTimers: true,
    now: () => clock,
    randomInt: (n) => rnd(n),
    onlineFetchAudio: async () => ({ body: Buffer.from('0123456789'), contentType: 'audio/mp4' }),
  });
  app = built.app;
  await app.ready();
  await db.insert(onlineTracks).values(TRACKS);
  built.online.store.invalidate();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

describe('coffres (demande de Tim, 02/12/2026)', () => {
  it('le gagnant d’une partie à plusieurs gagne un coffre, pas le second', async () => {
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await play(a, b);
    expect((await chestsOf(a)).chests).toMatchObject([{ source: 'online_win' }]);
    expect((await chestsOf(b)).chests).toEqual([]);
    // Annoncé sur l'écran de fin.
    const rows = await db.select().from(userChests);
    expect(rows).toHaveLength(1);
  });

  it('seul : coffre seulement si le tirage tombe dans les 2 %', async () => {
    const a = await makeUser(1);
    // Tirage du coffre (sur 1000) forcé au plus haut : rien.
    rnd = (n) => (n === 1000 ? 999 : counter++ % n);
    await play(a);
    expect((await chestsOf(a)).chests).toEqual([]);
    // Une heure plus tard, tirage forcé à 19 (< 20 pour mille) : coffre.
    clock = new Date(clock.getTime() + 3600_000);
    rnd = (n) => (n === 1000 ? 19 : counter++ % n);
    await play(a);
    expect((await chestsOf(a)).chests).toMatchObject([{ source: 'online_solo' }]);
  });

  it('aucune bonne réponse : pas de coffre, même seul et chanceux', async () => {
    const a = await makeUser(1);
    rnd = (n) => (n === 1000 ? 0 : counter++ % n);
    await built.online.engine.search(a);
    for (let i = 0; i < 40; i++) await tick(10_000);
    expect(built.online.engine.roomCount()).toBe(0);
    expect((await chestsOf(a)).chests).toEqual([]);
  });

  it('ouverture : tirée par le serveur, versée une seule fois, CSRF et propriétaire vérifiés', async () => {
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await play(a, b);
    const [chest] = (await chestsOf(a)).chests;
    const before = await readWallet(db, a.userId);
    expect((await call(a, 'POST', `/api/account/chests/${chest!.id}/open`, false)).statusCode).toBe(403);
    expect((await call(b, 'POST', `/api/account/chests/${chest!.id}/open`)).statusCode).toBe(404);
    // Tirage forcé : cosmétique (0 < 70), carte (0 < 25).
    rnd = () => 0;
    const res = await call(a, 'POST', `/api/account/chests/${chest!.id}/open`);
    expect(res.statusCode).toBe(200);
    const out = res.json<ChestOpenResult>();
    expect(out.left).toBe(0);
    expect(out.loot.gold).toBeGreaterThanOrEqual(60);
    expect(out.loot.cosmetic).not.toBeNull();
    expect(out.loot.card).not.toBeNull();
    expect(out.wallet.gold).toBe(before.gold + out.loot.gold);
    // Le cosmétique est à lui (boutique) et la carte dans sa collection.
    const owned = await db.select().from(userCosmetics).where(eq(userCosmetics.userId, a.userId));
    expect(owned.map((o) => `${o.kind}:${o.key}`)).toContain(`${out.loot.cosmetic!.kind}:${out.loot.cosmetic!.key}`);
    expect((await call(a, 'GET', '/api/account/shop')).json().owned).toContain(`${out.loot.cosmetic!.kind}:${out.loot.cosmetic!.key}`);
    const cards = await db.select().from(userCards).where(eq(userCards.userId, a.userId));
    expect(cards.some((c) => c.trackId === out.loot.card!.trackId && c.count >= 1)).toBe(true);
    // Deuxième ouverture : refusée, rien de plus versé.
    expect((await call(a, 'POST', `/api/account/chests/${chest!.id}/open`)).statusCode).toBe(409);
    expect((await readWallet(db, a.userId)).gold).toBe(out.wallet.gold);
    // Historique.
    const st = await chestsOf(a);
    expect(st.chests).toEqual([]);
    expect(st.opened).toMatchObject([{ id: chest!.id, loot: out.loot }]);
  });

  it('deux ouvertures simultanées : une seule passe', async () => {
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await play(a, b);
    const [chest] = (await chestsOf(a)).chests;
    const codes = (await Promise.all([1, 2, 3].map(() => call(a, 'POST', `/api/account/chests/${chest!.id}/open`)))).map((r) => r.statusCode).sort();
    expect(codes).toEqual([200, 409, 409]);
  });

  it('compte obligatoire, identifiant validé', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/account/chests' })).statusCode).toBe(401);
    const a = await makeUser(1);
    expect((await call(a, 'POST', '/api/account/chests/pas-un-id/open')).statusCode).toBe(400);
  });

  it('le coffre est donné une seule fois par partie', async () => {
    const a = await makeUser(1);
    const grant = built.chests.grant;
    expect(await grant(a.userId, 'online_win', 'partie-1')).toBe(true);
    expect(await grant(a.userId, 'online_win', 'partie-1')).toBe(false);
    expect((await chestsOf(a)).chests).toHaveLength(1);
  });
});
