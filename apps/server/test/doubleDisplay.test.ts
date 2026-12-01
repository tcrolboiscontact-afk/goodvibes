import type { PrivatePlayerState, PublicRoomState, SessionResponse } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { gameRounds, rooms } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { GameService } from '../src/game/gameService.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let game: GameService;
let db: Db;
let closeDb: () => Promise<void>;
let clock = Date.UTC(2026, 10, 30, 21, 0, 0);

beforeEach(async () => {
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app, game } = await buildApp(t.db, testConfig, { now: () => new Date(clock), manualTimers: true }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

/** MDJ en double affichage + `n` joueurs sur téléphone. */
async function setup(n: number, extra: Record<string, unknown> = {}) {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Écran' } })).json<SessionResponse>();
  const code = host.room.code;
  const players: SessionResponse[] = [];
  for (let i = 0; i < n; i++) {
    players.push((await app.inject({ method: 'POST', url: `/api/rooms/${code}/players`, payload: { nickname: `J${i}` } })).json<SessionResponse>());
  }
  const r = await app.inject({
    method: 'PATCH',
    url: `/api/rooms/${code}/settings`,
    headers: auth(host),
    payload: { display: 'BOTH', songsPerPlayer: 1, ...extra },
  });
  expect(r.statusCode).toBe(200);
  for (const p of players) {
    await app.inject({ method: 'PUT', url: `/api/rooms/${code}/players/me/photo`, headers: { ...auth(p), 'content-type': 'image/jpeg' }, payload: JPEG });
  }
  return { host, players, code };
}

const close = (code: string, host: SessionResponse) =>
  app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) });
const state = async (code: string, s: SessionResponse) =>
  (await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: s.playerId, token: s.token } })).json<SessionResponse>().room as PublicRoomState;

describe('double affichage : le MDJ est l’écran principal et ne joue pas (VALIDÉ 30/11)', () => {
  it('le MDJ n’est pas compté dans le minimum de 3 joueurs', async () => {
    const { host, code } = await setup(2);
    const r = await close(code, host);
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe('NOT_ENOUGH_PLAYERS');
  });

  it('le MDJ n’est pas candidat au tirage Malicieux ni à la sélection', async () => {
    const { host, players, code } = await setup(3, { malicious: true });
    expect((await close(code, host)).statusCode).toBe(200);
    const me = (s: SessionResponse) => app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(s) }).then((r) => r.json<PrivatePlayerState>());
    expect(await me(host)).toMatchObject({ requiredSongCount: 0, maliciousBonus: false });
    const drawn = (await Promise.all(players.map(me))).filter((s) => s.maliciousBonus);
    expect(drawn).toHaveLength(1); // floor(3 / 3), MDJ exclu
    const add = await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(host), payload: { catalogId: 'fake.0' } });
    expect(add.statusCode).toBe(403);
    expect((await state(code, host)).players.find((p) => p.id === host.playerId)?.isPlaying).toBe(false);
  });

  it('l’affichage ne change plus après la fermeture des inscriptions', async () => {
    const { host, code } = await setup(3);
    await close(code, host);
    const r = await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { display: 'PHONES' } });
    expect(r.statusCode).toBe(409);
  });

  it('partie sans le MDJ : ni morceau, ni vote, ni classement, mais ses commandes et la lecture', async () => {
    const { host, players, code } = await setup(3);
    await close(code, host);
    for (const [i, p] of players.entries()) {
      const r = await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(p), payload: { catalogId: `fake.${i}` } });
      expect(r.statusCode).toBe(201);
    }
    // Le MDJ n'a pas de photo : le lancement reste possible.
    const start = await app.inject({ method: 'POST', url: `/api/rooms/${code}/start`, headers: auth(host) });
    expect(start.statusCode, start.body).toBe(200);
    const [room] = await db.select().from(rooms).where(eq(rooms.joinCode, code));
    const rs = await db.select().from(gameRounds).where(eq(gameRounds.roomId, room!.id));
    expect(rs).toHaveLength(3);
    expect(rs.map((r) => r.ownerPlayerId)).not.toContain(host.playerId);

    const priv = (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(host) })).json<PrivatePlayerState>();
    expect(priv.hostPlayback).not.toBeNull();
    // Écran principal : seul l'appareil du MDJ diffuse, les téléphones restent muets.
    const guestPriv = (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(players[0]!) })).json<PrivatePlayerState>();
    expect(guestPriv.phonePlayback).toBeNull();
    await game.playbackEvent(room!.id, host.playerId, { roundNumber: 1, event: 'started', durationMs: 10_000 });
    clock += 10_000;
    await game.tick(room!.id);

    const vote = (s: SessionResponse, target: SessionResponse) =>
      app.inject({ method: 'POST', url: `/api/rooms/${code}/rounds/current/vote/confirm`, headers: auth(s), payload: { guessedPlayerId: target.playerId } });
    expect((await vote(host, players[0]!)).statusCode).toBe(409);
    expect((await vote(players[0]!, host)).statusCode).toBe(409);
    expect((await vote(players[0]!, players[1]!)).statusCode).toBe(200);

    const s = await state(code, host);
    expect(s.game!.leaderboard.map((e) => e.playerId)).not.toContain(host.playerId);
    expect(s.game!.leaderboard).toHaveLength(3);
    expect((await app.inject({ method: 'POST', url: `/api/rooms/${code}/pause`, headers: auth(host) })).statusCode).toBe(200);
  });
});
