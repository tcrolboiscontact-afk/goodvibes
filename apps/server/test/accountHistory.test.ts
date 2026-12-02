import {
  starterCosmeticIds,
  computeAccountStats,
  ACHIEVEMENT_CURRENCY,
  DAILY_GAME_CAP,
  RARITY_PRICE,
  findAchievement,
  gameReward,
  rewardOf,
  type AccountAchievements,
  type AccountStats,
  type PrivatePlayerState,
  type PublicRoomState,
  type SessionResponse,
  type ShopState,
} from '@musicover/shared';
import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addArtistImages } from '../src/accounts/historyService.js';
import { buildApp } from '../src/app.js';
import type { GoogleAuth, GoogleIdentity } from '../src/accounts/google.js';
import { gameRounds, rooms, userAchievements, userCosmetics, userGameSongs, userGames, userWallets, walletTransactions } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { GameService } from '../src/game/gameService.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let game: GameService;
let db: Db;
let closeDb: () => Promise<void>;
let clock: number;
let identity: GoogleIdentity;

const fakeGoogle: GoogleAuth = {
  start: () => ({ url: 'https://accounts.google.test/auth', state: 'etat', codeVerifier: 'verif' }),
  exchange: async () => identity,
};

beforeEach(async () => {
  identity = { sub: 'google-tim', email: 'tim@example.test', name: 'Tim' };
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  clock = Date.UTC(2026, 11, 1, 20, 0, 0);
  ({ app, game } = await buildApp(t.db, testConfig, { google: fakeGoogle, manualTimers: true, now: () => new Date(clock) }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const cookieOf = (res: LightMyRequestResponse, name: string) => res.cookies.find((c) => c.name === name)?.value;

async function login(sub: string) {
  identity = { sub, email: `${sub}@example.test`, name: sub };
  const start = await app.inject({ method: 'GET', url: '/api/auth/google' });
  const cb = await app.inject({
    method: 'GET',
    url: '/api/auth/google/callback?code=c&state=etat',
    cookies: { mc_oauth: cookieOf(start, 'mc_oauth')! },
  });
  const session = cookieOf(cb, 'mc_session')!;
  const me = await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } });
  return { session, csrf: me.json<{ csrfToken: string }>().csrfToken };
}
type Login = Awaited<ReturnType<typeof login>>;

const stats = async (l: Login) =>
  (await app.inject({ method: 'GET', url: '/api/account/stats', cookies: { mc_session: l.session } })).json<AccountStats>();

/** Ce que fait le front après avoir créé ou rejoint une ROOM en étant connecté. */
async function link(code: string, s: SessionResponse, l: Login) {
  const r = await app.inject({
    method: 'POST',
    url: `/api/rooms/${code}/players/me/apply-account-profile`,
    cookies: { mc_session: l.session },
    headers: { 'x-csrf-token': l.csrf, ...auth(s) },
  });
  expect(r.statusCode).toBe(200);
}

const stateOf = async (s: SessionResponse, code: string) =>
  (await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: s.playerId, token: s.token } })).json<SessionResponse>()
    .room as PublicRoomState;

/**
 * Partie complète à 3 joueurs, 1 morceau chacun. Votes : P0 trouve toujours ; P1 et P2 désignent
 * toujours P0 (donc trouvent P0 sur son morceau et se trompent sinon).
 */
async function playGame(accounts: Array<Login | null>) {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'P0' } })).json<SessionResponse>();
  const code = host.room.code;
  const ps = [host];
  for (let i = 1; i < 3; i++) {
    ps.push((await app.inject({ method: 'POST', url: `/api/rooms/${code}/players`, payload: { nickname: `P${i}` } })).json<SessionResponse>());
  }
  for (const [i, l] of accounts.entries()) if (l) await link(code, ps[i]!, l);
  await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { songsPerPlayer: 1 } });
  for (const p of ps) {
    await app.inject({ method: 'PUT', url: `/api/rooms/${code}/players/me/photo`, headers: { ...auth(p), 'content-type': 'image/jpeg' }, payload: JPEG });
  }
  await app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) });
  for (const [i, p] of ps.entries()) {
    const r = await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(p), payload: { catalogId: `fake.${i}` } });
    expect(r.statusCode).toBe(201);
  }
  expect((await app.inject({ method: 'POST', url: `/api/rooms/${code}/start`, headers: auth(host) })).statusCode).toBe(200);
  const [room] = await db.select().from(rooms).where(eq(rooms.joinCode, code));
  const roomId = room!.id;

  for (let guard = 0; guard < 50; guard++) {
    const s = await stateOf(host, code);
    if (s.status === 'FINISHED') break;
    if (s.status === 'PLAYING') {
      await game.playbackEvent(roomId, host.playerId, { roundNumber: s.game!.roundNumber, event: 'started' });
      clock += s.game!.listeningDurationMs ?? 30_000;
    } else if (s.status === 'VOTING') {
      const rs = await db.select().from(gameRounds).where(eq(gameRounds.roomId, roomId)).orderBy(asc(gameRounds.roundNumber));
      const owner = rs.find((r) => r.roundNumber === s.game!.roundNumber)!.ownerPlayerId;
      for (const p of ps) {
        const guess = p === host ? owner : host.playerId;
        if (guess === p.playerId) continue; // le propriétaire ne vote pas pour lui-même ici
        await app.inject({ method: 'POST', url: `/api/rooms/${code}/rounds/current/vote/confirm`, headers: auth(p), payload: { guessedPlayerId: guess } });
      }
      clock += 60_000;
    } else {
      clock += 60_000;
    }
    await game.tick(roomId);
  }
  const final = await stateOf(host, code);
  expect(final.status).toBe('FINISHED');
  return { code, roomId, host, ps, final };
}

describe('historique et statistiques des comptes (demande de Tim, 01/12/2026)', () => {
  it('sans session : 401 ; compte neuf : statistiques vides', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/account/stats' })).statusCode).toBe(401);
    const l = await login('neuf');
    const s = await stats(l);
    expect(s).toMatchObject({ gamesPlayed: 0, gamesWon: 0, winRate: null, accuracy: null, recentGames: [] });
  });

  it('une partie terminée est enregistrée pour les joueurs connectés seulement', async () => {
    const tim = await login('tim');
    const { final, ps } = await playGame([tim, null, null]);
    const rows = await db.select().from(userGames);
    // Un seul compte dans la partie : une seule ligne (les invités n'ont pas d'historique).
    expect(rows).toHaveLength(1);
    expect(await db.select().from(userGameSongs)).toHaveLength(1);

    const s = await stats(tim);
    const myRank = final.game!.leaderboard.find((e) => e.playerId === ps[0]!.playerId)!.rank;
    expect(s).toMatchObject({
      gamesPlayed: 1,
      gamesWon: myRank === 1 ? 1 : 0,
      correctGuesses: 2,
      guessOpportunities: 2,
      accuracy: 1,
      // P1 et P2 ont désigné P0 sur son morceau : démasqué à chaque fois.
      camouflageRate: 0,
      songsBrought: 1,
      distinctSongs: 1,
      hostedGames: 1,
      biggestGame: 3,
    });
    expect(s.recentGames).toHaveLength(1);
    expect(s.recentGames[0]).toMatchObject({ rank: myRank, playerCount: 3, correctGuesses: 2 });
    expect(s.awards.detective).toBe(1);
    expect(s.topArtists).toHaveLength(1);

    // L'état public de la ROOM ne révèle aucun lien avec un compte.
    expect(JSON.stringify(final)).not.toMatch(/user_?id|google/i);
  });

  it('chaque compte a ses propres statistiques ; une correction de score après la fin est reportée', async () => {
    const tim = await login('tim');
    const ana = await login('ana');
    const { code, host, ps } = await playGame([tim, ana, null]);
    const anaBefore = await stats(ana);
    expect(anaBefore).toMatchObject({ gamesPlayed: 1, correctGuesses: 1, guessOpportunities: 2, accuracy: 0.5 });

    const timBefore = await stats(tim);
    const r = await app.inject({
      method: 'POST',
      url: `/api/rooms/${code}/scores/adjust`,
      headers: auth(host),
      payload: { playerId: ps[0]!.playerId, delta: 10, reason: 'test' },
    });
    expect(r.statusCode).toBe(200);
    const timAfter = await stats(tim);
    expect(timAfter.gamesPlayed).toBe(1);
    expect(timAfter.bestScore).toBe(timBefore.bestScore! + 10);
    expect(timAfter.gamesWon).toBe(1);
  });

  it('plusieurs parties : cumul, série de victoires et morceaux différents', async () => {
    const tim = await login('tim');
    const g1 = await playGame([tim, null, null]);
    clock += 3600_000;
    const g2 = await playGame([tim, null, null]);
    const s = await stats(tim);
    expect(s.gamesPlayed).toBe(2);
    expect(s.correctGuesses).toBe(4);
    // Même morceau apporté deux fois : 2 apportés, 1 différent.
    expect(s.songsBrought).toBe(2);
    expect(s.distinctSongs).toBe(1);
    expect(s.topSongs[0]!.count).toBe(2);
    const won = [g1, g2].map((g) => g.final.game!.leaderboard.find((e) => e.playerId === g.host.playerId)!.rank === 1);
    expect(s.gamesWon).toBe(won.filter(Boolean).length);
    // Plus récente en premier.
    expect(new Date(s.recentGames[0]!.finishedAt).getTime()).toBeGreaterThan(new Date(s.recentGames[1]!.finishedAt).getTime());
  });

  it('effacer l’historique, puis suppression du compte en cascade', async () => {
    const tim = await login('tim');
    await playGame([tim, null, null]);
    expect((await app.inject({ method: 'DELETE', url: '/api/account/history', cookies: { mc_session: tim.session } })).statusCode).toBe(403);
    const del = await app.inject({ method: 'DELETE', url: '/api/account/history', cookies: { mc_session: tim.session }, headers: { 'x-csrf-token': tim.csrf } });
    expect(del.statusCode).toBe(200);
    expect((await stats(tim)).gamesPlayed).toBe(0);
    expect(await db.select().from(userGameSongs)).toHaveLength(0);

    await playGame([tim, null, null]);
    expect(await db.select().from(userGames)).toHaveLength(1);
    await app.inject({ method: 'DELETE', url: '/api/account', cookies: { mc_session: tim.session }, headers: { 'x-csrf-token': tim.csrf } });
    expect(await db.select().from(userGames)).toHaveLength(0);
    expect(await db.select().from(userGameSongs)).toHaveLength(0);
  });
});

const achievements = async (l: Login) =>
  (await app.inject({ method: 'GET', url: '/api/account/achievements', cookies: { mc_session: l.session } })).json<AccountAchievements>();
const equip = (l: Login, body: unknown, csrf = true) =>
  app.inject({
    method: 'PUT',
    url: '/api/account/cosmetics',
    cookies: { mc_session: l.session },
    headers: csrf ? { 'x-csrf-token': l.csrf } : {},
    payload: body as object,
  });
const unlocked = (a: AccountAchievements) => a.achievements.filter((x) => x.unlockedAt).map((x) => x.key);

describe('succès et garde-robe (demande de Tim, 01/12/2026)', () => {
  it('compte neuf : rien de débloqué, rien d’équipable', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/account/achievements' })).statusCode).toBe(401);
    const tim = await login('tim');
    const a = await achievements(tim);
    expect(unlocked(a)).toEqual([]);
    expect(a.achievements.find((x) => x.key === 'games_10')).toMatchObject({ current: 0, target: 10 });
    expect(a.equipped).toEqual({ title: null, nameEffect: null, banner: null, frame: null, podium: null });
    expect((await equip(tim, { title: 'rookie', nameEffect: null })).statusCode).toBe(403);
  });

  it('fin de partie : succès débloqués, annoncés au seul joueur concerné', async () => {
    const tim = await login('tim');
    const { code, ps } = await playGame([tim, null, null]);
    const a = await achievements(tim);
    expect(unlocked(a)).toContain('first_game');
    expect(a.achievements.find((x) => x.key === 'games_10')).toMatchObject({ current: 1, target: 10, unlockedAt: null });

    const me = await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(ps[0]!) });
    expect(me.json<PrivatePlayerState>().newAchievements).toEqual(expect.arrayContaining(['first_game']));
    // Un invité de la même partie : rien.
    const guest = await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(ps[1]!) });
    expect(guest.json<PrivatePlayerState>().newAchievements).toEqual([]);

    // Partie suivante : « Premiers pas » n'est plus annoncé (déjà acquis).
    clock += 3600_000;
    const g2 = await playGame([tim, null, null]);
    const me2 = await app.inject({ method: 'GET', url: `/api/rooms/${g2.code}/me`, headers: auth(g2.ps[0]!) });
    expect(me2.json<PrivatePlayerState>().newAchievements).not.toContain('first_game');
  });

  it('équiper : validé côté serveur, visible des autres joueurs, retirable', async () => {
    const tim = await login('tim');
    const { code, ps } = await playGame([tim, null, null]);
    // Partie suivante, dans une ROOM ouverte.
    const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Tim' } })).json<SessionResponse>();
    await link(host.room.code, host, tim);

    expect((await equip(tim, { title: 'rookie', nameEffect: null }, false)).statusCode).toBe(403); // CSRF
    expect((await equip(tim, { title: 'inconnu', nameEffect: null })).statusCode).toBe(400);
    expect((await equip(tim, { title: 'flawless', nameEffect: null })).statusCode).toBe(403); // pas débloqué
    expect((await equip(tim, { title: 'rookie', nameEffect: 'rookie' })).statusCode).toBe(400); // mauvais type
    expect((await equip(tim, { title: 'rookie', nameEffect: null, extra: 1 })).statusCode).toBe(400);
    expect((await equip(tim, { title: 'rookie', nameEffect: null })).statusCode).toBe(200);
    expect((await achievements(tim)).equipped).toEqual({ title: 'rookie', nameEffect: null, banner: null, frame: null, podium: null });

    const open = await stateOf(host, host.room.code);
    expect(open.players.find((p) => p.id === host.playerId)).toMatchObject({ title: 'rookie', nameEffect: null });
    // Partie terminée (ROOM encore ouverte) : le titre s'y affiche aussi ; invités sans cosmétique.
    const ended = await stateOf(ps[0]!, code);
    expect(ended.players.find((p) => p.id === ps[0]!.playerId)!.title).toBe('rookie');
    expect(ended.players.find((p) => p.id === ps[1]!.playerId)).toMatchObject({ title: null, nameEffect: null });

    expect((await equip(tim, { title: null, nameEffect: null })).statusCode).toBe(200);
    expect((await stateOf(host, host.room.code)).players[0]).toMatchObject({ title: null, nameEffect: null });
  });

  it('succès acquis conservés après effacement de l’historique ; supprimés avec le compte', async () => {
    const tim = await login('tim');
    await playGame([tim, null, null]);
    await app.inject({ method: 'DELETE', url: '/api/account/history', cookies: { mc_session: tim.session }, headers: { 'x-csrf-token': tim.csrf } });
    const a = await achievements(tim);
    expect(unlocked(a)).toContain('first_game');
    expect(a.achievements.find((x) => x.key === 'first_game')).toMatchObject({ current: 1, target: 1 });
    expect((await equip(tim, { title: 'rookie', nameEffect: null })).statusCode).toBe(200);

    await app.inject({ method: 'DELETE', url: '/api/account', cookies: { mc_session: tim.session }, headers: { 'x-csrf-token': tim.csrf } });
    expect(await db.select().from(userAchievements)).toHaveLength(0);
  });

  it('rattrapage : un historique antérieur débloque ses succès à la première consultation', async () => {
    const tim = await login('tim');
    await playGame([tim, null, null]);
    await db.delete(userAchievements);
    expect(unlocked(await achievements(tim))).toContain('first_game');
    const [row] = await db.select().from(userAchievements).where(eq(userAchievements.achievementKey, 'first_game'));
    expect(row!.roomId).toBeNull();
  });
});

describe('photos des artistes favoris', () => {
  const base = computeAccountStats([]);
  const artist = (name: string) => ({ name, count: 1, artworkUrls: [], imageUrl: null });
  const withArtists = { ...base, topArtists: [artist('Stromae'), artist('Angèle'), artist('Lent')] };

  it('ajoute la photo quand la source en a une ; erreur ou délai dépassé : null', async () => {
    const lookup = async (name: string) => {
      if (name === 'Angèle') throw new Error('réseau');
      if (name === 'Lent') return new Promise<string>((r) => setTimeout(() => r('https://trop-tard'), 200));
      return `https://img/${name}`;
    };
    const s = await addArtistImages(withArtists, lookup, 50);
    expect(s.topArtists.map((a) => a.imageUrl)).toEqual(['https://img/Stromae', null, null]);
  });

  it('sans source de photos (iTunes, démo) : statistiques inchangées', async () => {
    expect(await addArtistImages(withArtists, undefined)).toBe(withArtists);
  });
});

const shopOf = async (l: Login) =>
  (await app.inject({ method: 'GET', url: '/api/account/shop', cookies: { mc_session: l.session } })).json<ShopState>();
const buy = (l: Login, kind: string, key: string, csrf = true) =>
  app.inject({
    method: 'POST',
    url: '/api/account/shop/purchase',
    cookies: { mc_session: l.session },
    headers: csrf ? { 'x-csrf-token': l.csrf } : {},
    payload: { kind, key },
  });
const achievementGold = (keys: string[]) =>
  keys.reduce(
    (acc, k) => {
      const r = rewardOf(findAchievement(k)!)!;
      return { gold: acc.gold + ACHIEVEMENT_CURRENCY[r.rarity].gold, diamond: acc.diamond + ACHIEVEMENT_CURRENCY[r.rarity].diamond };
    },
    { gold: 0, diamond: 0 },
  );

describe('boutique et Disques (demande de Tim, 01/12/2026)', () => {
  it('compte neuf : porte-monnaie vide, achat refusé sans débit', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/account/shop' })).statusCode).toBe(401);
    const tim = await login('tim');
    const s = await shopOf(tim);
    expect(s.wallet).toEqual({ gold: 0, diamond: 0 });
    // Seulement les cadeaux de départ : décor de Ma salle et pièces d'avatar offertes (02/12/2026).
    expect(s.owned).toEqual(starterCosmeticIds().sort());
    expect(s.daily.cap).toEqual(DAILY_GAME_CAP);
    const r = await buy(tim, 'banner', 'dusk');
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe('INSUFFICIENT_FUNDS');
    expect(await db.select().from(userCosmetics)).toHaveLength(0);
    expect(await db.select().from(walletTransactions)).toHaveLength(0);
  });

  it('fin de partie : gains calculés par le serveur, une seule fois, succès compris', async () => {
    const tim = await login('tim');
    const { roomId } = await playGame([tim, null, null]);
    const [g] = await db.select().from(userGames);
    const unlockedKeys = (await db.select().from(userAchievements)).map((a) => a.achievementKey);
    const fromGame = gameReward({ rank: g!.rank, correctGuesses: g!.correctGuesses });
    const fromAch = achievementGold(unlockedKeys);
    const expected = { gold: fromGame.gold + fromAch.gold, diamond: fromGame.diamond + fromAch.diamond };
    const s = await shopOf(tim);
    expect(s.wallet).toEqual(expected);
    expect(s.daily.earned).toEqual(fromGame);
    // Une correction de score réenregistre la partie : aucun double gain.
    await db.transaction(async (tx) => {
      const { createHistoryService } = await import('../src/accounts/historyService.js');
      await createHistoryService().recordFinishedGame(tx as never, roomId);
    });
    expect((await shopOf(tim)).wallet).toEqual(expected);
  });

  it('plafond de 24 h sur les gains de partie', async () => {
    const tim = await login('tim');
    await playGame([tim, null, null]);
    const [first] = await db.select().from(walletTransactions).where(eq(walletTransactions.reason, 'game'));
    // Presque au plafond : la partie suivante ne rapporte que le reste (5 dorés, aucun diamant).
    await db.insert(walletTransactions).values({
      userId: first!.userId,
      reason: 'game',
      ref: 'simulé',
      gold: DAILY_GAME_CAP.gold - 5 - first!.gold,
      diamond: DAILY_GAME_CAP.diamond - first!.diamond,
      createdAt: new Date(clock),
    });
    clock += 60_000;
    await playGame([tim, null, null]);
    const games = await db.select().from(walletTransactions).where(eq(walletTransactions.reason, 'game'));
    const second = games.find((t) => t.ref !== 'simulé' && t.ref !== first!.ref);
    expect(second).toMatchObject({ gold: 5, diamond: 0 });
    expect((await shopOf(tim)).daily.earned).toEqual(DAILY_GAME_CAP);
    // 24 h plus tard, le compteur repart.
    clock += 24 * 3600_000 + 1;
    expect((await shopOf(tim)).daily.earned).toEqual({ gold: 0, diamond: 0 });
  });

  it('achat : prix fixé par le serveur, débit unique, possession, équipement visible en partie', async () => {
    const tim = await login('tim');
    await playGame([tim, null, null]);
    const w0 = (await shopOf(tim)).wallet;
    expect(w0.gold).toBeGreaterThanOrEqual(RARITY_PRICE.common.amount);

    expect((await buy(tim, 'banner', 'dusk', false)).statusCode).toBe(403); // CSRF
    expect((await buy(tim, 'banner', 'inconnue')).statusCode).toBe(400);
    expect((await buy(tim, 'frame', 'laurel')).statusCode).toBe(403); // exclusivité de succès
    expect((await buy(tim, 'frame', 'diamond_core')).json().error).toBe('INSUFFICIENT_FUNDS');
    const r = await app.inject({
      method: 'POST',
      url: '/api/account/shop/purchase',
      cookies: { mc_session: tim.session },
      headers: { 'x-csrf-token': tim.csrf },
      payload: { kind: 'banner', key: 'dusk', price: 0 },
    });
    expect(r.statusCode).toBe(400); // le client ne fixe pas le prix

    // Double clic : un seul débit.
    const [a, b] = await Promise.all([buy(tim, 'banner', 'dusk'), buy(tim, 'banner', 'dusk')]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    const s = await shopOf(tim);
    expect(s.wallet.gold).toBe(w0.gold - RARITY_PRICE.common.amount);
    expect(s.owned).toContain('banner:dusk');
    expect(s.owned).toContain('title:rookie'); // récompense de succès
    expect((await db.select().from(walletTransactions)).filter((t) => t.reason === 'purchase')).toHaveLength(1);

    // Équiper : seulement ce qui est possédé ; les autres catégories restent inchangées.
    const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Tim' } })).json<SessionResponse>();
    await link(host.room.code, host, tim);
    expect((await equip(tim, { frame: 'mint' })).statusCode).toBe(403);
    expect((await equip(tim, { title: 'rookie' })).statusCode).toBe(200);
    expect((await equip(tim, { banner: 'dusk' })).statusCode).toBe(200);
    expect((await shopOf(tim)).equipped).toMatchObject({ title: 'rookie', banner: 'dusk', frame: null });
    expect((await stateOf(host, host.room.code)).players[0]).toMatchObject({ banner: 'dusk', title: 'rookie', frame: null, podium: null });
    expect((await equip(tim, { banner: null })).statusCode).toBe(200);
    expect((await stateOf(host, host.room.code)).players[0]).toMatchObject({ banner: null, title: 'rookie' });
  });

  it('suppression du compte : porte-monnaie, journal et achats effacés', async () => {
    const tim = await login('tim');
    await playGame([tim, null, null]);
    expect((await buy(tim, 'banner', 'dusk')).statusCode).toBe(200);
    await app.inject({ method: 'DELETE', url: '/api/account', cookies: { mc_session: tim.session }, headers: { 'x-csrf-token': tim.csrf } });
    expect(await db.select().from(userWallets)).toHaveLength(0);
    expect(await db.select().from(walletTransactions)).toHaveLength(0);
    expect(await db.select().from(userCosmetics)).toHaveLength(0);
  });
});
