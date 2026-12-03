import { NO_COSMETICS, type OnlineMyState, type OnlineRoomState } from '@musicover/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccountService } from '../src/accounts/accountService.js';
import { readWallet } from '../src/accounts/wallet.js';
import { buildApp, type BuiltApp } from '../src/app.js';
import { adminActions, vipPerkUses, friendships, onlineParticipations, onlineTracks, userProfiles, pushSubscriptions, userAchievements, userCards, users, walletTransactions } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { OnlineUser } from '../src/online/onlineEngine.js';
import { parseRange } from '../src/online/onlineRoutes.js';
import { withLocalCatalog } from '../src/apple-music/localFirstCatalog.js';
import { DomainError } from '../src/errors.js';
import { createTestDb, testConfig } from './helpers.js';

let db: Db;
let closeDb: () => Promise<void>;
let built: BuiltApp;
let app: FastifyInstance;
let clock = new Date('2026-12-02T10:00:00Z');
const states = new Map<string, OnlineRoomState>();
const mine = new Map<string, OnlineMyState>();
const deadUrls = new Set<string>();
const pushed: Array<{ endpoint: string; payload: { title: string; body: string; url: string } }> = [];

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
  artistFans: i === 4 ? 20_000_000 : null,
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
  return { userId: u.id, nickname: `Joueur${n}`, photoUrl: null, composition: [], ...NO_COSMETICS, tester: false, session: s.token };
}

const tick = async (ms: number) => {
  clock = new Date(clock.getTime() + ms);
  await built.online.engine.tick();
};

beforeEach(async () => {
  clock = new Date('2026-12-02T10:00:00Z');
  states.clear();
  mine.clear();
  pushed.length = 0;
  deadUrls.clear();
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  let r = 0;
  built = await buildApp(t.db, { ...testConfig, music: { musicSource: 'itunes' } }, {
    manualTimers: true,
    now: () => clock,
    randomInt: (n) => r++ % n,
    onlineFetchAudio: async (url) => (deadUrls.has(url) ? 'gone' : { body: Buffer.from('0123456789'), contentType: 'audio/mp4' }),
    pushSender: async (sub, payload) => {
      pushed.push({ endpoint: sub.endpoint, payload: JSON.parse(payload) as { title: string; body: string; url: string } });
      return 201;
    },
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
    // Après le titre, on peut encore tenter l'artiste, mais pas regagner la carte.
    const again = await built.online.engine.guess(a.userId, TRACKS.find((t) => t.id === trackId)!.title);
    expect(again).toMatchObject({ ok: true, correct: false });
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
    const res = await built.online.engine.guess(b.userId, TRACKS.find((t) => t.id === first)!.title);
    expect(res).toMatchObject({ ok: true, correct: true, by: 'title' });
    // Titres trouvés : on laisse le temps de chercher l'artiste.
    await tick(1_600);
    expect(stateOf(a.userId)!.state.phase).toBe('playing');
    const artist = TRACKS.find((t) => t.id === first)!.artist;
    await built.online.engine.guess(a.userId, artist);
    await built.online.engine.guess(b.userId, artist);
    await tick(1_600);
    expect(stateOf(a.userId)!.state.phase).toBe('reveal');
  });

  it('carte trouvée : l’artiste reste caché jusqu’à la fin du temps (ou jusqu’à ce qu’on le trouve)', async () => {
    const { a, b } = await startDuo();
    const first = await findCurrent(a.userId);
    const track = TRACKS.find((t) => t.id === first)!;
    const json = JSON.stringify(stateOf(a.userId));
    expect(json).not.toContain(track.artist);
    expect(stateOf(a.userId)!.me.cards[0]!.card).toMatchObject({ title: track.title, artist: '' });
    await built.online.engine.guess(a.userId, track.artist);
    expect(stateOf(a.userId)!.me.cards[0]!.card.artist).toBe(track.artist);
    // L'autre joueur trouve le titre sans l'artiste : caché pour lui, révélé à la fin.
    const res = await built.online.engine.guess(b.userId, track.title);
    expect(res).toMatchObject({ ok: true, correct: true, card: { artist: '' } });
    await tick(30_000);
    expect(stateOf(b.userId)!.me.cards[0]!.card.artist).toBe(track.artist);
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
    // Succès du mode en ligne (02/12/2026) : vérifiés juste après la fin, sans bloquer le moteur.
    const keysOf = async (userId: string) =>
      (await db.select().from(userAchievements).where(eq(userAchievements.userId, userId))).map((x) => x.achievementKey);
    for (let i = 0; i < 50 && !(await keysOf(b.userId)).includes('online_first'); i++) await new Promise((r) => setTimeout(r, 20));
    expect(await keysOf(a.userId)).toEqual(expect.arrayContaining(['online_first', 'online_win', 'online_perfect']));
    const kb = await keysOf(b.userId);
    expect(kb).toContain('online_first');
    expect(kb).not.toContain('online_win');
    expect(kb).not.toContain('online_perfect');
  });

  it('musique de victoire : choisie parmi ses cartes, jouée pour le gagnant d’une partie à plusieurs', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    const csrf = async (u: { session: string }) =>
      (await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: u.session } })).json<{ csrfToken: string }>().csrfToken;
    const put = async (u: { session: string }, trackId: string | null) =>
      app.inject({
        method: 'PUT',
        url: '/api/collection/victory-track',
        cookies: { mc_session: u.session },
        headers: { 'x-csrf-token': await csrf(u) },
        payload: { trackId },
      });
    // Carte non possédée : refusée. Sans jeton CSRF : refusé.
    expect((await put(a, 't5')).statusCode).toBe(404);
    expect(
      (await app.inject({ method: 'PUT', url: '/api/collection/victory-track', cookies: { mc_session: a.session }, payload: { trackId: null } })).statusCode,
    ).toBe(403);
    const [track] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't5'));
    await built.online.store.grantCard(a.userId, track!, 'g:victoire');
    expect((await put(a, 't5')).statusCode).toBe(200);
    const got = await app.inject({ method: 'GET', url: '/api/collection/victory-track', cookies: { mc_session: a.session } });
    expect(got.json()).toEqual({ victoryTrackId: 't5' });
    expect((await app.inject({ method: 'GET', url: '/api/collection', cookies: { mc_session: a.session } })).json().victoryTrackId).toBe('t5');
    expect(await built.online.store.victoryTrack(a.userId)).toMatchObject({ trackId: 't5', title: 'Tempete' });
    // Fin de partie gagnée par a : sa musique est cherchée pour toute la salle.
    const spy = vi.spyOn(built.online.store, 'victoryTrack');
    await built.online.engine.search(a);
    await built.online.engine.search(b);
    await tick(30_000);
    await tick(5_000);
    for (let round = 1; round <= 8; round++) {
      await tick(2_000);
      await findCurrent(a.userId);
      await tick(30_000);
      await tick(8_000);
    }
    expect(built.online.engine.roomCount()).toBe(0);
    expect(spy).toHaveBeenCalledWith(a.userId);
    expect(spy).not.toHaveBeenCalledWith(b.userId);
    spy.mockRestore();
    // Retirer la musique.
    expect((await put(a, null)).statusCode).toBe(200);
    expect(await built.online.store.victoryTrack(a.userId)).toBeNull();
  });

  it('collection complétée : récompense versée une seule fois', async () => {
    await seed();
    const a = await makeUser(1);
    const alpha = await db.select().from(onlineTracks).where(eq(onlineTracks.artistId, 'alpha'));
    const results = [];
    for (const t of alpha) results.push(await built.online.store.grantCard(a.userId, t, `g:${t.id}`));
    expect(results.slice(0, 3).every((r) => r.completed.length === 0)).toBe(true);
    expect(results[3]!.completed.map((c) => c.key)).toContain('artist:artiste-alpha');
    const coll = await db
      .select()
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, a.userId), eq(walletTransactions.reason, 'collection')));
    expect(coll.map((c) => c.ref)).toContain('artist:artiste-alpha');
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
      await tick(30_000);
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

  it('série de jours : statut et bonus moyen des joueurs au tirage', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    const daysAgo = (d: number) => new Date(clock.getTime() - d * 86_400_000);
    // a : hier et avant-hier (la partie d'aujourd'hui fera 3 jours, +10 %) ; b : rien.
    await db.insert(onlineParticipations).values([1, 2].map((d) => ({ userId: a.userId, gameId: crypto.randomUUID(), startedAt: daysAgo(d) })));
    const status = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: a.session } });
    expect(status.json().streak).toEqual({ days: 2, playedToday: false, bonusPct: 10 });
    const spy = vi.spyOn(built.online.store, 'drawTracks');
    await built.online.engine.search(a);
    await built.online.engine.search(b);
    await tick(30_000);
    expect(spy).toHaveBeenCalledWith(8, 5, { style: undefined });
    spy.mockRestore();
    const after = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: a.session } });
    expect(after.json().streak).toEqual({ days: 3, playedToday: true, bonusPct: 10 });
  });

  it('collection : cartes possédées et silhouettes sans indice', async () => {
    await seed();
    const a = await makeUser(1);
    const [track] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't0'));
    await built.online.store.grantCard(a.userId, track!, 'g:1');
    const overview = await app.inject({ method: 'GET', url: '/api/collection', cookies: { mc_session: a.session } });
    const body = overview.json<{ cards: Array<{ trackId: string }>; collections: Array<{ key: string; owned: number; total: number }> }>();
    expect(body.cards.map((c) => c.trackId)).toEqual(['t0']);
    expect(body.collections.find((c) => c.key === 'artist:artiste-alpha')).toMatchObject({ owned: 1, total: 4 });
    const detail = await app.inject({ method: 'GET', url: '/api/collection/artist%3Aartiste-alpha', cookies: { mc_session: a.session } });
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

describe('mode en ligne : retours du 02/12 (titre seul, artiste, testeur, tirage)', () => {
  async function startSolo(tester = false) {
    await seed();
    const a = await makeUser(1);
    if (tester) await db.update(users).set({ friendCode: '7E095153' }).where(eq(users.id, a.userId));
    a.tester = tester;
    await built.online.engine.search(a);
    await tick(30_000);
    await tick(5_000);
    return a;
  }

  function currentTrack(userId: string) {
    // Les tests lisent le morceau via le compte testeur seulement ; ici on le retrouve par élimination.
    return built.online.engine.stateFor(userId)!;
  }

  it('l’artiste ne débloque pas la carte mais rapporte un bonus de Disques d’or, une fois', async () => {
    const a = await startSolo(true);
    const peek = currentTrack(a.userId).me.peek!;
    const track = TRACKS.find((t) => t.title === peek.title)!;
    const res = await built.online.engine.guess(a.userId, track.artist);
    expect(res).toMatchObject({ ok: true, correct: false });
    const gold = (res as { artist: { gold: number } | null }).artist?.gold ?? 0;
    expect(gold).toBeGreaterThanOrEqual(2);
    expect(gold).toBeLessThanOrEqual(15);
    const again = await built.online.engine.guess(a.userId, track.artist);
    expect(again).toMatchObject({ ok: true, correct: false, artist: null });
    expect(await db.select().from(userCards).where(eq(userCards.userId, a.userId))).toHaveLength(0);
    expect((await readWallet(db, a.userId)).gold).toBe(gold);
    // Le titre débloque ensuite la carte.
    expect(await built.online.engine.guess(a.userId, track.title)).toMatchObject({ ok: true, correct: true, by: 'title' });
    expect(currentTrack(a.userId).me).toMatchObject({ artistGold: gold, artistFound: { gold } });
  });

  it('artiste très connu : petit bonus ; inconnu : bonus moyen', async () => {
    const { artistBonusGold } = await import('@musicover/shared');
    expect(artistBonusGold(20_000_000)).toBe(2);
    expect(artistBonusGold(10_000)).toBe(15);
    expect(artistBonusGold(null)).toBeGreaterThan(2);
  });

  it('compte de test : morceau visible et 30 s entre deux parties ; les autres ne voient rien', async () => {
    const a = await startSolo(true);
    const me = currentTrack(a.userId).me;
    expect(me.peek).not.toBeNull();
    expect(TRACKS.map((t) => t.title)).toContain(me.peek!.title);
    await built.online.engine.leave(a.userId);
    clock = new Date(clock.getTime() + 20_000);
    await expect(built.online.engine.search(a)).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    clock = new Date(clock.getTime() + 10_000);
    await expect(built.online.engine.search(a)).resolves.toBeUndefined();
    const status = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: a.session } });
    expect(status.json()).toMatchObject({ cooldownMs: 30_000 });

    const b = await makeUser(2);
    await built.online.engine.search(b);
    await tick(30_000);
    await tick(5_000);
    expect(currentTrack(b.userId).me.peek).toBeNull();
  });

  it('code 7E4K-NRGJ : une minute entre deux parties, sans l’œil', async () => {
    await seed();
    const a = await makeUser(1);
    await db.update(users).set({ friendCode: '7E4KNRGJ' }).where(eq(users.id, a.userId));
    await built.online.engine.search(a);
    await tick(30_000);
    expect(currentTrack(a.userId).me.peek).toBeNull();
    await built.online.engine.leave(a.userId);
    clock = new Date(clock.getTime() + 20_000);
    await expect(built.online.engine.search(a)).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    clock = new Date(clock.getTime() + 41_000);
    await expect(built.online.engine.search(a)).resolves.toBeUndefined();
    const status = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: a.session } });
    expect(status.json()).toMatchObject({ cooldownMs: 60_000 });
  });

  it('départ impossible (erreur serveur) : la salle ne reste pas bloquée à 0', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await built.online.engine.search(a);
    await built.online.engine.search(b);
    const spy = vi.spyOn(built.online.store, 'drawTracks').mockRejectedValue(new Error('base indisponible'));
    await tick(30_000);
    await tick(250);
    expect(stateOf(a.userId)!.state.phase).toBe('lobby');
    await tick(250);
    // Salle fermée (les joueurs reçoivent l'état « terminé ») au lieu de rester bloquée.
    expect(stateOf(a.userId)).toBeNull();
    expect(stateOf(b.userId)).toBeNull();
    spy.mockRestore();
    // Rien n'a été compté : les joueurs peuvent relancer tout de suite.
    await expect(built.online.engine.search(a)).resolves.toBeUndefined();
  });

  it('catalogue chargé une seule fois même avec des appels simultanés', async () => {
    await seed();
    const { createOnlineStore } = await import('../src/online/onlineStore.js');
    const store = createOnlineStore(db, { randomInt: (n) => Math.floor(Math.random() * n), requirePreview: true });
    const sizes = await Promise.all([store.poolSize(), store.poolSize(), store.drawTracks(8), store.poolSize()]);
    expect(sizes[0]).toBe(sizes[1]);
    expect(sizes[2]).toHaveLength(8);
  });

  it('tirage : au moins un Tube ou plus et deux Single/Hit, sans doublon', async () => {
    const rarities = ['faceb', 'faceb', 'faceb', 'faceb', 'single', 'single', 'hit', 'hit', 'tube', 'classique', 'legende', 'faceb'];
    await db.insert(onlineTracks).values(
      Array.from({ length: 60 }, (_, i) => ({
        id: `d${i}`,
        title: `Titre ${i}`,
        artist: `Artiste ${i}`,
        previewUrl: `https://audio-ssl.itunes.apple.com/p/${i}.m4a`,
        rarity: rarities[i % rarities.length]!,
      })),
    );
    built.online.store.invalidate();
    let seen = { high: 0, legende: 0 };
    for (let k = 0; k < 40; k++) {
      const draw = await built.online.store.drawTracks(8);
      expect(draw).toHaveLength(8);
      expect(new Set(draw.map((t) => t.id)).size).toBe(8);
      const high = draw.filter((t) => ['tube', 'classique', 'legende'].includes(t.rarity));
      expect(high.length).toBeGreaterThanOrEqual(1);
      expect(draw.filter((t) => ['single', 'hit'].includes(t.rarity)).length).toBeGreaterThanOrEqual(2);
      seen = { high: seen.high + high.length, legende: seen.legende + draw.filter((t) => t.rarity === 'legende').length };
    }
    expect(seen.high).toBeGreaterThanOrEqual(40);
  });

  it('cosmétiques équipés visibles des autres joueurs', async () => {
    await seed();
    const a = await makeUser(1);
    await built.online.engine.search({ ...a, title: 'creator', frame: 'gold' });
    const p = stateOf(a.userId)!.state.players[0]!;
    expect(p).toMatchObject({ title: 'creator', frame: 'gold' });
  });
});

describe('mode en ligne : invitations d’amis', () => {
  it('invite pendant la recherche, l’ami rejoint la même salle (et reçoit une notification)', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await db.insert(pushSubscriptions).values({ userId: b.userId, endpoint: 'https://push.example/b', p256dh: 'x'.repeat(20), auth: 'y'.repeat(8) });
    expect(() => built.online.engine.invite(a.userId, b.userId)).toThrow();
    await built.online.engine.search(a);
    await tick(25_000);
    const inv = built.online.engine.invite(a.userId, b.userId);
    expect(stateOf(a.userId)!.me.invited).toEqual([b.userId]);
    // La salle reste ouverte au moins 30 s de plus.
    await tick(10_000);
    expect(stateOf(a.userId)!.state.phase).toBe('lobby');
    expect(built.online.engine.invitationsFor(b.userId).map((i) => i.id)).toEqual([inv.id]);
    await built.online.engine.join(b, inv.id);
    expect(stateOf(b.userId)!.state.roomId).toBe(stateOf(a.userId)!.state.roomId);
    expect(built.online.engine.invitationsFor(b.userId)).toHaveLength(0);
    await new Promise((r) => setTimeout(r, 20));
    expect(pushed.map((p) => p.payload.url)).toContain('/en-ligne');
    // À l'échéance, la partie démarre pour les deux (bug signalé par Tim le 02/12).
    await tick(30_000);
    expect(stateOf(a.userId)!.state.phase).toBe('intro');
    expect(stateOf(b.userId)!.state.phase).toBe('intro');
  });

  it('rejoindre respecte la limite d’une heure et l’expiration', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await db.insert(onlineParticipations).values({ userId: b.userId, gameId: crypto.randomUUID(), startedAt: new Date(clock.getTime() - 60_000) });
    await built.online.engine.search(a);
    const inv = built.online.engine.invite(a.userId, b.userId);
    await expect(built.online.engine.join(b, inv.id)).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    const c = await makeUser(3);
    await expect(built.online.engine.join(c, inv.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('notifications et écoute de la collection', () => {
  it('prévient quand la partie en ligne est de nouveau disponible, une seule fois', async () => {
    const a = await makeUser(1);
    await db.insert(pushSubscriptions).values({ userId: a.userId, endpoint: 'https://push.example/a', p256dh: 'x'.repeat(20), auth: 'y'.repeat(8) });
    await db.insert(onlineParticipations).values({ userId: a.userId, gameId: crypto.randomUUID(), startedAt: clock });
    const sweep = () => built.push.sweepOnlineReady((id) => built.online.engine.cooldownFor(id));
    expect(await sweep()).toBe(0);
    clock = new Date(clock.getTime() + 3_600_001);
    expect(await sweep()).toBe(1);
    expect(await sweep()).toBe(0);
    expect(pushed[0]!.payload.url).toBe('/en-ligne');
  });

  it('abonnement : compte et CSRF requis, adresse HTTPS', async () => {
    const a = await makeUser(1);
    const login = await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: a.session } });
    const csrf = login.json<{ csrfToken: string }>().csrfToken;
    const body = { endpoint: 'https://push.example/x', keys: { p256dh: 'p'.repeat(40), auth: 'a'.repeat(16) }, onlineReady: true, friendInvites: false };
    expect((await app.inject({ method: 'PUT', url: '/api/push/subscription', payload: body })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PUT', url: '/api/push/subscription', payload: body, cookies: { mc_session: a.session } })).statusCode).toBe(403);
    const bad = await app.inject({ method: 'PUT', url: '/api/push/subscription', payload: { ...body, endpoint: 'http://x' }, cookies: { mc_session: a.session }, headers: { 'x-csrf-token': csrf } });
    expect(bad.statusCode).toBe(400);
    const ok = await app.inject({ method: 'PUT', url: '/api/push/subscription', payload: body, cookies: { mc_session: a.session }, headers: { 'x-csrf-token': csrf } });
    expect(ok.json()).toEqual({ subscription: { onlineReady: true, friendInvites: false } });
    const look = await app.inject({ method: 'POST', url: '/api/push/lookup', payload: { endpoint: body.endpoint }, cookies: { mc_session: a.session }, headers: { 'x-csrf-token': csrf } });
    expect(look.json()).toEqual({ subscription: { onlineReady: true, friendInvites: false } });
  });

  it('écoute d’une carte : seulement si elle est possédée', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    const [track] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't3'));
    await built.online.store.grantCard(a.userId, track!, 'g:1');
    const own = await app.inject({ method: 'GET', url: '/api/collection/cards/t3/audio', cookies: { mc_session: a.session } });
    expect(own.statusCode).toBe(200);
    const other = await app.inject({ method: 'GET', url: '/api/collection/cards/t3/audio', cookies: { mc_session: b.session } });
    expect(other.statusCode).toBe(404);
  });

  it('extrait mort chez Apple : morceau plus tiré, carte gardée', async () => {
    await seed();
    const a = await makeUser(1);
    const [track] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't3'));
    await built.online.store.grantCard(a.userId, track!, 'g:1');
    await built.online.store.drawTracks(1); // catalogue chargé en mémoire
    deadUrls.add(track!.previewUrl!);
    const res = await app.inject({ method: 'GET', url: '/api/collection/cards/t3/audio', cookies: { mc_session: a.session } });
    expect(res.statusCode).toBe(404);
    const [after] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't3'));
    expect(after!.previewDeadAt).not.toBeNull();
    for (let i = 0; i < 5; i++) {
      const draw = await built.online.store.drawTracks(11, 0, { guarantees: false });
      expect(draw).toHaveLength(11);
      expect(draw.map((t) => t.id)).not.toContain('t3');
    }
    // Toujours dans la collection du joueur.
    expect(await built.online.store.ownedPreview(a.userId, 't3')).toBe(track!.previewUrl);
  });

  it('recherche entre amis : d’abord notre catalogue, Apple seulement si peu de résultats', async () => {
    await seed();
    const inner = {
      mode: 'itunes' as const,
      search: vi.fn(async () => [{ catalogId: '999', title: 'Soleil (remix)', artistName: 'Autre', albumName: '', artworkUrl: null, previewDurationMs: null }]),
      getSong: vi.fn(async () => null),
    };
    await db.insert(onlineTracks).values(
      Array.from({ length: 12 }, (_, i) => ({ ...TRACKS[0]!, id: String(1000 + i), title: `Étoile ${i}`, artist: 'Zoé', albumId: `z${i}` })),
    );
    const cat = withLocalCatalog(inner, db);
    // 12 résultats locaux (accents ignorés) : Apple n'est pas appelé.
    const many = await cat.search('etoile zoe', 25);
    expect(many).toHaveLength(12);
    expect(inner.search).not.toHaveBeenCalled();
    // Peu de résultats locaux : complétés par Apple, sans doublon.
    await db.insert(onlineTracks).values({ ...TRACKS[0]!, id: '2000', title: 'Soleil levant', albumId: 'sl' });
    const few = await cat.search('soleil', 25);
    expect(few.map((s) => s.catalogId)).toEqual(['2000', '999']);
    // Apple refuse (quota) : les résultats locaux suffisent.
    inner.search.mockRejectedValueOnce(new DomainError('CATALOG_RATE_LIMITED', 'quota'));
    expect((await cat.search('soleil levant', 25)).map((s) => s.catalogId)).toEqual(['2000']);
    // Relecture d'un morceau connu sans appel réseau ; identifiants « t3 » (non Apple) ignorés.
    expect((await cat.getSong('2000'))?.previewUrl).toBe(TRACKS[0]!.previewUrl);
    expect(inner.getSong).not.toHaveBeenCalled();
  });

  it('collection d’un ami : visible et écoutable entre amis seulement', async () => {
    await seed();
    const [a, b, c] = await Promise.all([makeUser(1), makeUser(2), makeUser(3)]);
    const [track] = await db.select().from(onlineTracks).where(eq(onlineTracks.id, 't3'));
    await built.online.store.grantCard(a.userId, track!, 'g:1');
    await db.insert(friendships).values({ requesterId: a.userId, addresseeId: b.userId, status: 'ACCEPTED' });
    const get = (who: { session: string }, url: string) => app.inject({ method: 'GET', url, cookies: { mc_session: who.session } });
    const overview = await get(b, `/api/friends/${a.userId}/cards`);
    expect(overview.statusCode).toBe(200);
    expect(overview.json().cards.map((x: { trackId: string }) => x.trackId)).toEqual(['t3']);
    expect((await get(b, `/api/friends/${a.userId}/cards/collections/artist%3Aartiste-alpha`)).statusCode).toBe(200);
    expect((await get(b, `/api/friends/${a.userId}/cards/t3/audio`)).statusCode).toBe(200);
    expect((await get(b, `/api/friends/${a.userId}/cards/t4/audio`)).statusCode).toBe(404);
    // Pas ami : refusé.
    expect((await get(c, `/api/friends/${a.userId}/cards`)).statusCode).toBe(403);
    expect((await get(c, `/api/friends/${a.userId}/cards/t3/audio`)).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: `/api/friends/${a.userId}/cards` })).statusCode).toBe(401);
  });

  it('résumé des collections : pochettes des cartes possédées seulement, répartition des raretés', async () => {
    await seed();
    const a = await makeUser(1);
    const overview = await built.online.store.overview(a.userId);
    const alpha = overview.collections.find((c) => c.key === 'artist:artiste-alpha')!;
    expect(alpha.coverUrls).toEqual([]);
    expect(alpha.rarityCounts).toEqual({ single: 4 });
  });
});

describe('statut VIP (demande de Tim, 02/12/2026)', () => {
  async function makeVip(n: number) {
    const u = await makeUser(n);
    await db.update(userProfiles).set({ vipSince: new Date(clock.getTime() - 1000), vipSource: 'admin' }).where(eq(userProfiles.userId, u.userId));
    return u;
  }
  const csrfOf = async (session: string) =>
    (await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } })).json<{ csrfToken: string }>().csrfToken;

  it('interface admin : invisible (404) pour les autres, VIP donné, listé, journalisé puis retiré', async () => {
    const [admin, other, target] = await Promise.all([makeUser(1), makeUser(2), makeUser(3)]);
    await db.update(users).set({ friendCode: '7E095153' }).where(eq(users.id, admin.userId));
    const [t] = await db.select({ code: users.friendCode }).from(users).where(eq(users.id, target.userId));
    const call = async (who: { session: string }, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object, csrf = true) =>
      app.inject({ method, url, payload, cookies: { mc_session: who.session }, headers: csrf ? { 'x-csrf-token': await csrfOf(who.session) } : {} });
    expect((await call(other, 'GET', '/api/admin/vip')).statusCode).toBe(404);
    expect((await call(other, 'POST', '/api/admin/vip', { code: t!.code, days: null })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/admin/me' })).statusCode).toBe(404);
    expect((await call(admin, 'GET', '/api/admin/me')).json()).toEqual({ admin: true });
    // CSRF exigé pour donner le statut.
    expect((await call(admin, 'POST', '/api/admin/vip', { code: t!.code, days: 30 }, false)).statusCode).toBe(403);
    const granted = await call(admin, 'POST', '/api/admin/vip', { code: `${t!.code.slice(0, 4)}-${t!.code.slice(4)}`, days: 30 });
    expect(granted.statusCode).toBe(200);
    expect(granted.json().vip).toMatchObject({ source: 'admin', until: new Date(clock.getTime() + 30 * 86_400_000).toISOString() });
    const list = (await call(admin, 'GET', '/api/admin/vip')).json<{ vips: Array<{ userId: string }> }>().vips;
    expect(list.map((v) => v.userId)).toEqual([target.userId]);
    // Logo diamant visible sur son compte et chez ses amis ; exclusivités possédées.
    const account = await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: target.session } });
    expect(account.json().account.equipped.vip).toBe(true);
    const shop = await app.inject({ method: 'GET', url: '/api/account/shop', cookies: { mc_session: target.session } });
    expect(shop.json().owned).toEqual(expect.arrayContaining(['banner:vip_diamond', 'title:vip_diamond', 'nameEffect:diamond']));
    expect((await call(admin, 'DELETE', `/api/admin/vip/${target.userId}`)).statusCode).toBe(200);
    expect((await call(admin, 'GET', '/api/admin/vip')).json().vips).toEqual([]);
    const shopAfter = await app.inject({ method: 'GET', url: '/api/account/shop', cookies: { mc_session: target.session } });
    expect(shopAfter.json().owned).not.toContain('banner:vip_diamond');
    expect((await db.select().from(adminActions)).map((a) => a.action)).toEqual(['vip_grant', 'vip_revoke']);
  });

  it('VIP expiré : plus de statut', async () => {
    const u = await makeUser(1);
    await db.update(userProfiles).set({ vipSince: new Date('2026-01-01'), vipUntil: new Date(clock.getTime() - 1) }).where(eq(userProfiles.userId, u.userId));
    const status = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: u.session } });
    expect(status.json()).toMatchObject({ vip: false, gamesPerHour: 1 });
  });

  it('3 parties par heure glissante', async () => {
    await seed();
    const v = await makeVip(1);
    const at = (min: number) => new Date(clock.getTime() - min * 60_000);
    await db.insert(onlineParticipations).values([
      { userId: v.userId, gameId: crypto.randomUUID(), startedAt: at(50) },
      { userId: v.userId, gameId: crypto.randomUUID(), startedAt: at(10) },
    ]);
    const status = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: v.session } });
    expect(status.json()).toMatchObject({ vip: true, gamesPerHour: 3, gamesLeft: 1, nextGameAt: null });
    await db.insert(onlineParticipations).values({ userId: v.userId, gameId: crypto.randomUUID(), startedAt: at(5) });
    await expect(built.online.engine.search(v)).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    // La plus ancienne des 3 sort de l'heure : de nouveau possible.
    expect((await built.online.engine.nextGameAt(v.userId))?.toISOString()).toBe(new Date(at(50).getTime() + 3_600_000).toISOString());
  });

  it('gains x2 en or et x1,5 en diamant', async () => {
    const v = await makeVip(1);
    const { credit } = await import('../src/accounts/wallet.js');
    expect(await credit(db, v.userId, 'online', 'g1', { gold: 40, diamond: 1 })).toEqual({ gold: 80, diamond: 2 });
    expect(await credit(db, v.userId, 'collection', 'c1', { gold: 50, diamond: 2 })).toEqual({ gold: 100, diamond: 3 });
    expect(await readWallet(db, v.userId)).toEqual({ gold: 180, diamond: 5 });
  });

  it('manches bonus : une par VIP (2 au plus), animation des VIP, carte gagnée hors classement', async () => {
    await seed();
    const [v, w, x] = await Promise.all([makeVip(1), makeVip(2), makeVip(3)]);
    for (const u of [v, w, x]) await built.online.engine.search(u);
    await tick(30_000);
    expect(stateOf(v.userId)!.state).toMatchObject({ totalRounds: 10, mainRounds: 8 });
    expect(stateOf(v.userId)!.state.bonusSponsors.map((s) => s.userId).sort()).toEqual([v.userId, w.userId, x.userId].sort());
    expect(stateOf(v.userId)!.state.players.every((p) => p.vip === false || p.vip === true)).toBe(true);
    await tick(5_000);
    for (let round = 1; round <= 8; round++) {
      await tick(30_000);
      await tick(8_000);
    }
    expect(stateOf(v.userId)!.state.phase).toBe('bonus');
    expect(stateOf(v.userId)!.state.nextAudioUrl).not.toBeNull();
    await tick(6_000);
    expect(stateOf(v.userId)!.state).toMatchObject({ phase: 'playing', roundNumber: 9 });
    const found = await findCurrent(v.userId);
    expect(found).toBeTruthy();
    expect((await db.select().from(userCards).where(eq(userCards.userId, v.userId))).map((c) => c.trackId)).toContain(found);
    await tick(30_000);
    await tick(8_000);
    expect(stateOf(v.userId)!.state.roundNumber).toBe(10);
    await tick(30_000);
    await tick(8_000);
    const parts = await db.select().from(onlineParticipations).where(eq(onlineParticipations.userId, v.userId));
    // Bonne réponse en manche bonus : pas comptée au classement.
    expect(parts[0]).toMatchObject({ correct: 0 });
  });

  it('sans VIP : pas de manche bonus', async () => {
    await seed();
    const [a, b] = await Promise.all([makeUser(1), makeUser(2)]);
    await built.online.engine.search(a);
    await built.online.engine.search(b);
    await tick(30_000);
    expect(stateOf(a.userId)!.state).toMatchObject({ totalRounds: 8, mainRounds: 8, bonusSponsors: [] });
  });

  it('partie bonus du jour : passe outre les 3 parties de l’heure, une fois toutes les 24 h', async () => {
    await seed();
    const v = await makeVip(1);
    const at = (min: number) => new Date(clock.getTime() - min * 60_000);
    await db.insert(onlineParticipations).values([10, 20, 30].map((m) => ({ userId: v.userId, gameId: crypto.randomUUID(), startedAt: at(m) })));
    await expect(built.online.engine.search(v)).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    await built.online.engine.search(v, { dailyBonus: true });
    // Pas encore utilisée tant que la partie n'a pas commencé.
    expect(await db.select().from(vipPerkUses)).toHaveLength(0);
    await tick(30_000);
    expect((await db.select().from(vipPerkUses)).map((p) => p.perk)).toEqual(['daily_game']);
    await built.online.engine.leave(v.userId);
    await expect(built.online.engine.search(v, { dailyBonus: true })).rejects.toMatchObject({ code: 'ONLINE_COOLDOWN' });
    const status = await app.inject({ method: 'GET', url: '/api/online/status', cookies: { mc_session: v.session } });
    expect(status.json().vipPerks.dailyGameReadyAt).toBe(new Date(clock.getTime() + 86_400_000).toISOString());
    // Pas VIP : refusé.
    const n = await makeUser(2);
    await expect(built.online.engine.search(n, { dailyBonus: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('partie au style choisi : salle à part, une par jour', async () => {
    await seed();
    const [v, n] = await Promise.all([makeVip(1), makeUser(2)]);
    await built.online.engine.search(v, { style: 'pop' });
    await built.online.engine.search(n);
    expect(stateOf(v.userId)!.state.roomId).not.toBe(stateOf(n.userId)!.state.roomId);
    expect(stateOf(v.userId)!.state.style).toBe('pop');
    await tick(30_000);
    // Catalogue de test sans ce style : la partie se remplit quand même.
    expect(stateOf(v.userId)!.state.mainRounds).toBe(8);
    expect((await db.select().from(vipPerkUses)).map((p) => p.perk)).toEqual(['style_game']);
    await built.online.engine.leave(v.userId);
    await built.online.engine.leave(n.userId);
    await expect(built.online.engine.search(v, { style: 'rock' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(built.online.engine.search(n, { style: 'rock' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('carte offerte du mois : VIP, collection à 80 %, une par mois ; indices sur les silhouettes', async () => {
    await seed();
    // Collection d'artiste de 6 cartes (5 possédées = 83 %).
    await db.insert(onlineTracks).values([12, 13].map((i) => ({ ...TRACKS[0]!, id: `t${i}`, title: `Bonus ${i}`, albumId: `al${i}` })));
    built.online.store.invalidate();
    const v = await makeVip(1);
    const csrf = await csrfOf(v.session);
    const overview = await built.online.store.overview(v.userId);
    const big = [...overview.collections].sort((a, b) => b.total - a.total)[0]!;
    const keyUrl = `/api/collection/${encodeURIComponent(big.key)}`;
    const get = async () => (await app.inject({ method: 'GET', url: keyUrl, cookies: { mc_session: v.session } })).json();
    const first = await get();
    expect(first.vipGift).toEqual({ available: true, eligible: false, minOwnedPct: 80 });
    expect(first.cards[0].card).toHaveProperty('style');
    const gift = (slot: number) => app.inject({ method: 'POST', url: `${keyUrl}/gift`, payload: { slot }, cookies: { mc_session: v.session }, headers: { 'x-csrf-token': csrf } });
    expect((await gift(0)).statusCode).toBe(403);
    // Posséder 80 % de la collection (toutes les cartes sauf une si elle en a 5 ou plus).
    const p = await built.online.store.pool();
    const coll = p.byKey.get(big.key)!;
    const keep = Math.ceil(coll.trackIds.length * 0.8);
    expect(keep).toBeLessThan(coll.trackIds.length);
    {
      for (const id of coll.trackIds.slice(0, keep)) await built.online.store.grantCard(v.userId, p.byId.get(id)!, `x:${id}`);
      expect((await get()).vipGift.eligible).toBe(true);
      expect((await gift(0)).statusCode).toBe(404);
      const res = await gift(coll.trackIds.length - 1);
      expect(res.statusCode).toBe(200);
      expect((await db.select().from(userCards).where(eq(userCards.userId, v.userId))).map((c) => c.trackId)).toContain(coll.trackIds.at(-1));
      expect((await get()).vipGift.available).toBe(false);
      expect((await gift(coll.trackIds.length - 1)).statusCode).toBe(404);
    }
    // Pas VIP : ni indices ni carte offerte.
    const n = await makeUser(2);
    const plain = (await app.inject({ method: 'GET', url: keyUrl, cookies: { mc_session: n.session } })).json();
    expect(plain.vipGift).toBeNull();
    expect(plain.cards[0].card).not.toHaveProperty('style');
  });

  it('ajouter en ami un joueur croisé en ligne, pas un inconnu', async () => {
    const [a, b, c] = await Promise.all([makeUser(1), makeUser(2), makeUser(3)]);
    const gameId = crypto.randomUUID();
    await db.insert(onlineParticipations).values([
      { userId: a.userId, gameId, startedAt: clock },
      { userId: b.userId, gameId, startedAt: clock },
    ]);
    const add = async (from: { session: string }, to: string) =>
      app.inject({ method: 'POST', url: `/api/online/players/${to}/friend`, cookies: { mc_session: from.session }, headers: { 'x-csrf-token': await csrfOf(from.session) } });
    expect((await add(a, b.userId)).json()).toEqual({ status: 'PENDING' });
    expect((await add(b, a.userId)).json()).toEqual({ status: 'ACCEPTED' });
    expect((await add(a, c.userId)).statusCode).toBe(404);
  });
});

describe('tirage : simulation de 10 000 parties', () => {
  it('chances d’apparition conformes aux valeurs annoncées', async () => {
    const { createOnlineStore } = await import('../src/online/onlineStore.js');
    const { randomInt } = await import('node:crypto');
    const rarities = ['faceb', 'single', 'hit', 'tube', 'classique', 'legende'] as const;
    await db.insert(onlineTracks).values(
      rarities.flatMap((r, k) =>
        Array.from({ length: 30 }, (_, i) => ({
          id: `s${k}-${i}`,
          title: `T${k}-${i}`,
          artist: `A${k}-${i}`,
          previewUrl: `https://audio-ssl.itunes.apple.com/p/${k}-${i}.m4a`,
          rarity: r,
        })),
      ),
    );
    const store = createOnlineStore(db, { randomInt: (n) => randomInt(n), requirePreview: true });
    const simulate = async (bonusPct: number) => {
      const games = 10_000;
      const count = Object.fromEntries(rarities.map((r) => [r, 0])) as Record<(typeof rarities)[number], number>;
      const atLeastOne = { ...count };
      for (let g = 0; g < games; g++) {
        const draw = await store.drawTracks(8, bonusPct);
        const seen = new Set<string>();
        for (const t of draw) {
          count[t.rarity as keyof typeof count]++;
          seen.add(t.rarity);
        }
        for (const r of seen) atLeastOne[r as keyof typeof count]++;
        expect(draw.filter((t) => ['tube', 'classique', 'legende'].includes(t.rarity)).length).toBeGreaterThanOrEqual(1);
        expect(draw.filter((t) => ['single', 'hit'].includes(t.rarity)).length).toBeGreaterThanOrEqual(2);
      }
      const perGame = (r: keyof typeof count) => count[r] / games;
      if (process.env.SIM_LOG) console.log(JSON.stringify({ bonusPct, perGame: rarities.map((r) => [r, perGame(r)]), atLeastOne }));
      return { perGame, atLeastOne: (r: keyof typeof count) => atLeastOne[r] / games };
    };
    // Attendu sans série : Hit 0,63, Tube 1,03, Classique 0,08, Légende 0,018 par partie.
    const base = await simulate(0);
    expect(base.perGame('tube')).toBeGreaterThan(0.97);
    expect(base.perGame('tube')).toBeLessThan(1.09);
    expect(base.perGame('hit')).toBeGreaterThan(0.56);
    expect(base.perGame('hit')).toBeLessThan(0.69);
    expect(base.perGame('classique')).toBeGreaterThan(0.065);
    expect(base.perGame('classique')).toBeLessThan(0.095);
    expect(base.perGame('legende')).toBeGreaterThan(0.011);
    expect(base.perGame('legende')).toBeLessThan(0.026);
    expect(base.atLeastOne('legende')).toBeLessThan(0.03);
    // Plus la rareté est haute, moins elle apparaît (le Tube est soutenu par la garantie).
    expect(base.perGame('faceb')).toBeGreaterThan(base.perGame('hit'));
    expect(base.perGame('classique')).toBeGreaterThan(base.perGame('legende'));
    // Série au maximum (+30 %) : Légende 0,020, Classique 0,089 par partie environ.
    const boosted = await simulate(30);
    expect(boosted.perGame('classique')).toBeGreaterThan(0.075);
    expect(boosted.perGame('classique')).toBeLessThan(0.105);
    expect(boosted.perGame('legende')).toBeGreaterThan(0.013);
    expect(boosted.perGame('legende')).toBeLessThan(0.029);
  }, 240_000);
});
