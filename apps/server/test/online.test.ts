import type { OnlineMyState, OnlineRoomState } from '@musicover/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAccountService } from '../src/accounts/accountService.js';
import { readWallet } from '../src/accounts/wallet.js';
import { buildApp, type BuiltApp } from '../src/app.js';
import { onlineParticipations, onlineTracks, userCards, walletTransactions } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { OnlineUser } from '../src/online/onlineEngine.js';
import { parseRange } from '../src/online/onlineRoutes.js';
import { createTestDb, testConfig } from './helpers.js';

let db: Db;
let closeDb: () => Promise<void>;
let built: BuiltApp;
let app: FastifyInstance;
let clock = new Date('2026-12-02T10:00:00Z');
const states = new Map<string, OnlineRoomState>();
const mine = new Map<string, OnlineMyState>();

/** 12 morceaux : 4 de « Artiste A » (collection), les autres d'artistes différents. */
const TRACKS = Array.from({ length: 12 }, (_, i) => ({
  id: `t${i}`,
  title: ['Soleil', 'Montagne', 'Riviere', 'Papillon', 'Horizon', 'Tempete', 'Lumiere', 'Cascade', 'Volcan', 'Galaxie', 'Boussole', 'Mirage'][i]!,
  artist: i < 4 ? 'Artiste Alpha' : ['Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India'][i - 4]!,
  artistId: i < 4 ? 'alpha' : `g${i}`,
  album: 'Album',
  albumId: `al${i}`,
  previewUrl: `https://audio-ssl.itunes.apple.com/preview/${i}.m4a`,
  deezerRank: 500_000,
  rarity: 'single',
}));

async function seed() {
  await db.insert(onlineTracks).values(TRACKS);
  built.online.store.invalidate();
}

async function makeUser(n: number): Promise<OnlineUser & { session: string }> {
  const accounts = createAccountService(db);
  const u = await accounts.upsertFromGoogle({ sub: `sub-${n}`, email: null, name: `Joueur${n}` });
  const s = await accounts.createSession(u.id);
  return { userId: u.id, nickname: `Joueur${n}`, photoUrl: null, composition: [], session: s.token };
}

const tick = async (ms: number) => {
  clock = new Date(clock.getTime() + ms);
  await built.online.engine.tick();
};

beforeEach(async () => {
  clock = new Date('2026-12-02T10:00:00Z');
  states.clear();
  mine.clear();
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  let r = 0;
  built = await buildApp(t.db, { ...testConfig, music: { musicSource: 'itunes' } }, {
    manualTimers: true,
    now: () => clock,
    randomInt: (n) => r++ % n,
    onlineFetchAudio: async () => ({ body: Buffer.from('0123456789'), contentType: 'audio/mp4' }),
  });
  app = built.app;
  await app.ready();
  // Capture des émissions du moteur (sans socket) : on espionne via stateFor après chaque étape.
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

function stateOf(userId: string) {
  return built.online.engine.stateFor(userId);
}

async function findCurrent(userId: string): Promise<string> {
  for (const t of TRACKS) {
    const res = await built.online.engine.guess(userId, t.title);
    if (res.ok && res.correct) return t.id;
  }
  throw new Error('aucun morceau trouvé');
}

describe('mode en ligne : recherche et salle d’attente', () => {
  it('refuse sans catalogue suffisant', async () => {
    const u = await makeUser(1);
    await expect(built.online.engine.search(u)).rejects.toMatchObject({ code: 'POOL_NOT_READY' });
  });

  it('regroupe jusqu’à 5 joueurs, le 6e ouvre une autre salle', async () => {
    await seed();
    const users = await Promise.all([1, 2, 3, 4, 5, 6].map(makeUser));
    for (const u of users) await built.online.engine.search(u);
    expect(built.online.engine.roomCount()).toBe(2);
    expect(stateOf(users[0]!.userId)!.state.players).toHaveLength(5);
    expect(stateOf(users[5]!.userId)!.state.players).toHaveLength(1);
  });

  it('une seule recherche à la fois par compte', async () => {
    await seed();
    const u = await makeUser(1);
    await built.online.engine.search(u);
    await expect(built.online.engine.search(u)).rejects.toMatchObject({ code: 'ALREADY_PLAYING' });
  });

  it('démarre 30 s après le premier joueur ; quitter la salle d’attente ne consomme pas l’heure', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await built.online.engine.search(a);
    await tick(10_000);
    await built.online.engine.search(b);
    await built.online.engine.leave(b.userId);
    await tick(19_000);
    expect(stateOf(a.userId)!.state.phase).toBe('lobby');
    await tick(1_000);
    expect(stateOf(a.userId)!.state.phase).toBe('intro');
    expect(await built.online.engine.nextGameAt(b.userId)).toBeNull();
    expect(await built.online.engine.nextGameAt(a.userId)).not.toBeNull();
  });

  it('pas de nouvelle arrivée dans les 3 dernières secondes', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await built.online.engine.search(a);
    await tick(28_000);
    await built.online.engine.search(b);
    expect(built.online.engine.roomCount()).toBe(2);
  });
});

describe('mode en ligne : partie', () => {
  async function startDuo() {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await built.online.engine.search(a);
    await built.online.engine.search(b);
    await tick(30_000); // intro
    await tick(5_000); // morceau 1
    return { a, b };
  }

  it('ne dévoile jamais le titre ni l’artiste avant la révélation', async () => {
    const { a } = await startDuo();
    const { state, me } = stateOf(a.userId)!;
    expect(state.phase).toBe('playing');
    expect(state.audioUrl).toMatch(/^\/api\/online\/audio\//);
    const json = JSON.stringify({ state, me });
    for (const t of TRACKS) {
      expect(json).not.toContain(t.title);
      expect(json).not.toContain(t.artist);
      expect(json).not.toContain(t.previewUrl);
      expect(json).not.toContain(`"${t.id}"`);
    }
  });

  it('bonne réponse : carte gagnée tout de suite, gardée même en quittant', async () => {
    const { a } = await startDuo();
    await tick(4_000);
    const wrong = await built.online.engine.guess(a.userId, 'rien à voir');
    expect(wrong).toMatchObject({ ok: true, correct: false });
    const trackId = await findCurrent(a.userId);
    const again = await built.online.engine.guess(a.userId, 'peu importe');
    expect(again.ok).toBe(false);
    const cards = await db.select().from(userCards).where(eq(userCards.userId, a.userId));
    expect(cards.map((c) => c.trackId)).toEqual([trackId]);
    await built.online.engine.leave(a.userId);
    expect(await db.select().from(userCards).where(eq(userCards.userId, a.userId))).toHaveLength(1);
    expect(stateOf(a.userId)).toBeNull();
  });

  it('révélation : morceau dévoilé, noté « manqué » pour qui ne l’a pas trouvé', async () => {
    const { a, b } = await startDuo();
    await findCurrent(a.userId);
    await tick(30_000);
    const sb = stateOf(b.userId)!;
    expect(sb.state.phase).toBe('reveal');
    expect(sb.state.reveal?.title).toBeTruthy();
    expect(sb.me.missed).toHaveLength(1);
    expect(stateOf(a.userId)!.me.cards).toHaveLength(1);
    // Le son du morceau suivant est prêt pendant la pause.
    expect(sb.state.nextAudioUrl).toMatch(/^\/api\/online\/audio\//);
  });

  it('écourte l’écoute quand tout le monde a trouvé', async () => {
    const { a, b } = await startDuo();
    const first = await findCurrent(a.userId);
    const res = await built.online.engine.guess(b.userId, TRACKS.find((t) => t.id === first)!.artist);
    expect(res).toMatchObject({ ok: true, correct: true, by: 'artist' });
    await tick(1_600);
    expect(stateOf(a.userId)!.state.phase).toBe('reveal');
  });

  it('8 morceaux, classement par bonnes réponses puis rapidité, podium en Disques', async () => {
    const { a, b } = await startDuo();
    for (let round = 1; round <= 8; round++) {
      await tick(2_000);
      await findCurrent(a.userId);
      if (round <= 3) await findCurrent(b.userId);
      await tick(30_000);
      expect(stateOf(a.userId)?.state.phase).toBe('reveal');
      if (round < 8) await tick(8_000);
    }
    expect(stateOf(a.userId)?.state.roundNumber).toBe(8);
    await tick(8_000);
    expect(built.online.engine.roomCount()).toBe(0);
    const wa = await readWallet(db, a.userId);
    const wb = await readWallet(db, b.userId);
    expect(wa.diamond).toBe(1);
    expect(wa.gold).toBeGreaterThanOrEqual(40);
    expect(wb.diamond).toBe(0);
    expect(wb.gold).toBeGreaterThanOrEqual(25);
    const parts = await db.select().from(onlineParticipations);
    expect(parts.find((p) => p.userId === a.userId)).toMatchObject({ correct: 8, rank: 1 });
    expect(parts.find((p) => p.userId === b.userId)).toMatchObject({ correct: 3, rank: 2 });
  });

  it('collection complétée : récompense versée une seule fois', async () => {
    await seed();
    const a = await makeUser(1);
    const alpha = await db.select().from(onlineTracks).where(eq(onlineTracks.artistId, 'alpha'));
    const results = [];
    for (const t of alpha) results.push(await built.online.store.grantCard(a.userId, t, `g:${t.id}`));
    expect(results.slice(0, 3).every((r) => r.completed.length === 0)).toBe(true);
    expect(results[3]!.completed.map((c) => c.key)).toContain('artist:alpha');
    const coll = await db
      .select()
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, a.userId), eq(walletTransactions.reason, 'collection')));
    expect(coll.map((c) => c.ref)).toContain('artist:alpha');
  });

  it('une partie par heure, comptée depuis le début de la dernière', async () => {
    const { a } = await startDuo();
    await built.online.engine.leave(a.userId);
    await expect(built.online.engine.search(a)).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    // Début de partie à 10:00:30 : rejouable à 11:00:30.
    clock = new Date('2026-12-02T11:00:29Z');
    await expect(built.online.engine.search(a)).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    clock = new Date('2026-12-02T11:00:31Z');
    await expect(built.online.engine.search(a)).resolves.toBeUndefined();
  });

  it('partie seule : jouée, sans podium', async () => {
    await seed();
    const a = await makeUser(1);
    await built.online.engine.search(a);
    await tick(30_000);
    await tick(5_000);
    for (let round = 1; round <= 8; round++) {
      await findCurrent(a.userId);
      await tick(2_000);
      await tick(8_000);
    }
    expect(built.online.engine.roomCount()).toBe(0);
    const w = await readWallet(db, a.userId);
    expect(w.diamond).toBe(0);
  });

  it('doublon : exemplaire gardé et Disques d’or', async () => {
    await seed();
    const a = await makeUser(1);
    const [track] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't5'));
    const first = await built.online.store.grantCard(a.userId, track!, 'g1:1');
    const second = await built.online.store.grantCard(a.userId, track!, 'g2:1');
    expect(first).toMatchObject({ count: 1, duplicateGold: 0 });
    expect(second).toMatchObject({ count: 2, duplicateGold: 3 });
    expect((await readWallet(db, a.userId)).gold).toBe(3);
  });

  it('limite les essais par morceau', async () => {
    const { a } = await startDuo();
    let last;
    for (let i = 0; i < 26; i++) last = await built.online.engine.guess(a.userId, `faux ${i}`);
    expect(last).toMatchObject({ ok: false });
  });
});

describe('mode en ligne : routes', () => {
  it('compte obligatoire', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/online/status' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/collection' })).statusCode).toBe(401);
  });

  it('statut, son par jeton (plages d’octets), réservé aux joueurs de la partie', async () => {
    await seed();
    const [a, b, c] = await Promise.all([makeUser(1), makeUser(2), makeUser(3)]);
    const status = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: a.session } });
    expect(status.json()).toMatchObject({ nextGameAt: null, poolReady: true, poolSize: 12 });
    await built.online.engine.search(a);
    await built.online.engine.search(b);
    await tick(30_000);
    const url = stateOf(a.userId)!.state.nextAudioUrl!;
    const full = await app.inject({ method: 'GET', url, cookies: { mc_session: a.session } });
    expect(full.statusCode).toBe(200);
    expect(full.body).toBe('0123456789');
    const part = await app.inject({ method: 'GET', url, cookies: { mc_session: b.session }, headers: { range: 'bytes=2-4' } });
    expect(part.statusCode).toBe(206);
    expect(part.body).toBe('234');
    expect(part.headers['content-range']).toBe('bytes 2-4/10');
    const outsider = await app.inject({ method: 'GET', url, cookies: { mc_session: c.session } });
    expect(outsider.statusCode).toBe(404);
  });

  it('collection : cartes possédées et silhouettes sans indice', async () => {
    await seed();
    const a = await makeUser(1);
    const [track] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't0'));
    await built.online.store.grantCard(a.userId, track!, 'g:1');
    const overview = await app.inject({ method: 'GET', url: '/api/collection', cookies: { mc_session: a.session } });
    const body = overview.json<{ cards: Array<{ trackId: string }>; collections: Array<{ key: string; owned: number; total: number }> }>();
    expect(body.cards.map((c) => c.trackId)).toEqual(['t0']);
    expect(body.collections.find((c) => c.key === 'artist:alpha')).toMatchObject({ owned: 1, total: 4 });
    const detail = await app.inject({ method: 'GET', url: '/api/collection/artist%3Aalpha', cookies: { mc_session: a.session } });
    const d = detail.json<{ cards: Array<{ owned: boolean; card: Record<string, unknown> }> }>();
    const hidden = d.cards.filter((x) => !x.owned);
    expect(hidden).toHaveLength(3);
    for (const h of hidden) expect(Object.keys(h.card).sort()).toEqual(['rarity', 'slot']);
  });

  it('parseRange', () => {
    expect(parseRange('bytes=0-', 10)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
    expect(parseRange('bytes=20-', 10)).toBeNull();
    expect(parseRange(undefined, 10)).toBeNull();
  });
});

describe('mode en ligne : temps réel', () => {
  it('compte obligatoire et une seule connexion par compte', async () => {
    await seed();
    await app.listen({ port: 0, host: '127.0.0.1' });
    const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const a = await makeUser(1);
    const open = (cookie?: string): Socket =>
      connect(`${base}/online`, {
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
        extraHeaders: cookie ? { cookie } : {},
      });
    const result = (s: Socket) =>
      new Promise<string>((resolve) => {
        s.on('connect', () => resolve('ok'));
        s.on('connect_error', (e) => resolve(e.message));
      });
    const anon = open();
    expect(await result(anon)).toBe('UNAUTHORIZED');
    const first = open(`mc_session=${a.session}`);
    expect(await result(first)).toBe('ok');
    const second = open(`mc_session=${a.session}`);
    expect(await result(second)).toBe('ALREADY_CONNECTED');
    const state = new Promise<OnlineRoomState>((resolve) => first.on('online.state', resolve));
    const ack = await first.emitWithAck('online.search');
    expect(ack).toEqual({ ok: true });
    expect((await state).phase).toBe('lobby');
    // Fermer la page = quitter la partie.
    first.disconnect();
    await new Promise((r) => setTimeout(r, 100));
    expect(built.online.engine.isPlaying(a.userId)).toBe(false);
    anon.disconnect();
    second.disconnect();
  });
});
