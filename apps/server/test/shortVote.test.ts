import { VOTE_ALL_CONFIRMED_GRACE_MS, VOTING_DURATION_MS, type PublicRoomState, type SessionResponse } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { rooms as roomsTable } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { GameService } from '../src/game/gameService.js';
import type { RoomService } from '../src/rooms/roomService.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let game: GameService;
let rooms: RoomService;
let db: Db;
let closeDb: () => Promise<void>;
let clock = Date.now();

beforeEach(async () => {
  clock = Date.now();
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app, game, rooms } = await buildApp(t.db, testConfig, { now: () => new Date(clock), manualTimers: true }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

/** Partie de 4 joueurs, tous connectés, arrivée en phase de vote (10 s écoulées sur 20). */
async function toVoting() {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'P0' } })).json<SessionResponse>();
  const code = host.room.code;
  const all = [host];
  for (let i = 1; i < 4; i++) {
    all.push((await app.inject({ method: 'POST', url: `/api/rooms/${code}/players`, payload: { nickname: `P${i}` } })).json<SessionResponse>());
  }
  await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { songsPerPlayer: 1 } });
  for (const p of all) {
    await app.inject({ method: 'PUT', url: `/api/rooms/${code}/players/me/photo`, headers: { ...auth(p), 'content-type': 'image/jpeg' }, payload: JPEG });
  }
  await app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) });
  for (const [i, p] of all.entries()) {
    await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(p), payload: { catalogId: `fake.${[0, 1, 2, 11][i]}` } });
  }
  expect((await app.inject({ method: 'POST', url: `/api/rooms/${code}/start`, headers: auth(host) })).statusCode).toBe(200);
  for (const p of all) await rooms.setPresence(p.playerId, true);
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.joinCode, code));
  await game.playbackEvent(room!.id, host.playerId, { roundNumber: 1, event: 'started', durationMs: 10_000 });
  clock += 10_000;
  await game.tick(room!.id);
  clock += 10_000; // 10 s de vote restantes
  return { code, all, host, roomId: room!.id };
}

const state = async (code: string, s: SessionResponse) =>
  (await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: s.playerId, token: s.token } })).json<SessionResponse>().room as PublicRoomState;
const confirm = (code: string, s: SessionResponse, target: SessionResponse) =>
  app.inject({ method: 'POST', url: `/api/rooms/${code}/rounds/current/vote/confirm`, headers: auth(s), payload: { guessedPlayerId: target.playerId } });
const remaining = (s: PublicRoomState) => new Date(s.game!.deadlineAt!).getTime() - clock;

describe('vote écourté quand tout le monde a voté (VALIDÉ 30/11)', () => {
  it('le dernier vote ramène l’échéance à 2 s, puis la révélation suit', async () => {
    const t = await toVoting();
    for (const [i, p] of t.all.entries()) {
      expect(remaining(await state(t.code, t.host))).toBe(10_000);
      await confirm(t.code, p, t.all[(i + 1) % 4]!);
    }
    expect(remaining(await state(t.code, t.host))).toBe(VOTE_ALL_CONFIRMED_GRACE_MS);
    clock += VOTE_ALL_CONFIRMED_GRACE_MS;
    await game.tick(t.roomId);
    expect((await state(t.code, t.host)).status).toBe('REVEAL');
  });

  it('le vote leurre du propriétaire compte : sans lui, rien ne change', async () => {
    const t = await toVoting();
    // On ne connaît pas le propriétaire côté client : 3 votes sur 4 ne déclenchent jamais.
    for (const [i, p] of t.all.slice(0, 3).entries()) await confirm(t.code, p, t.all[(i + 1) % 4]!);
    expect(remaining(await state(t.code, t.host))).toBe(10_000);
  });

  it('un joueur déconnecté ne bloque pas ; s’il revient, il redevient attendu', async () => {
    const t = await toVoting();
    await rooms.setPresence(t.all[3]!.playerId, false);
    await rooms.setPresence(t.all[3]!.playerId, true); // revenu : attendu
    for (const [i, p] of t.all.slice(0, 3).entries()) await confirm(t.code, p, t.all[(i + 1) % 4]!);
    expect(remaining(await state(t.code, t.host))).toBe(10_000);
    await rooms.setPresence(t.all[3]!.playerId, false);
    expect(await game.checkVotingComplete(t.roomId)).toBe(true);
    expect(remaining(await state(t.code, t.host))).toBe(VOTE_ALL_CONFIRMED_GRACE_MS);
  });

  it('exclusion pendant le vote (départ) : le joueur parti ne bloque plus', async () => {
    const t = await toVoting();
    for (const [i, p] of t.all.slice(0, 3).entries()) await confirm(t.code, p, t.all[(i + 1) % 4]!);
    await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/players/${t.all[3]!.playerId}/exclude`, headers: auth(t.host) });
    expect(remaining(await state(t.code, t.host))).toBe(VOTE_ALL_CONFIRMED_GRACE_MS);
  });

  it('pendant une pause rien ne se déclenche ; à la reprise la règle est réévaluée', async () => {
    const t = await toVoting();
    for (const [i, p] of t.all.slice(0, 3).entries()) await confirm(t.code, p, t.all[(i + 1) % 4]!);
    await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/pause`, headers: auth(t.host) });
    await rooms.setPresence(t.all[3]!.playerId, false);
    expect(await game.checkVotingComplete(t.roomId)).toBe(false);
    expect((await state(t.code, t.host)).status).toBe('PAUSED');
    await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/resume`, headers: auth(t.host) });
    expect(remaining(await state(t.code, t.host))).toBe(VOTE_ALL_CONFIRMED_GRACE_MS);
  });

  it('dernier vote juste avant l’échéance : jamais plus tard que l’échéance initiale', async () => {
    const t = await toVoting();
    for (const [i, p] of t.all.slice(0, 3).entries()) await confirm(t.code, p, t.all[(i + 1) % 4]!);
    clock += 9_500; // 0,5 s restante
    await confirm(t.code, t.all[3]!, t.all[0]!);
    expect(remaining(await state(t.code, t.host))).toBe(500);
    expect(VOTING_DURATION_MS).toBe(20_000);
  });
});
