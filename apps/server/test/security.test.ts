import {
  REVEAL_DURATION_MS,
  VOTING_DURATION_MS,
  type ClientToServerEvents,
  type PrivatePlayerState,
  type PublicRoomState,
  type ServerToClientEvents,
  type SessionResponse,
} from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { gameRounds, rooms, songSelections } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { GameService } from '../src/game/gameService.js';
import { createTestDb, testConfig } from './helpers.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let app: FastifyInstance;
let game: GameService;
let db: Db;
let closeDb: () => Promise<void>;
let base: string;
let clock = Date.now();
const sockets: ClientSocket[] = [];

beforeEach(async () => {
  clock = Date.now();
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app, game } = await buildApp(t.db, testConfig, { now: () => new Date(clock), manualTimers: true }));
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.disconnect();
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

async function setup(n = 4) {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'P0' } })).json<SessionResponse>();
  const code = host.room.code;
  const all = [host];
  for (let i = 1; i < n; i++) {
    all.push((await app.inject({ method: 'POST', url: `/api/rooms/${code}/players`, payload: { nickname: `P${i}` } })).json<SessionResponse>());
  }
  await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { songsPerPlayer: 1 } });
  for (const p of all) {
    await app.inject({ method: 'PUT', url: `/api/rooms/${code}/players/me/photo`, headers: { ...auth(p), 'content-type': 'image/jpeg' }, payload: JPEG });
  }
  await app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) });
  for (const [i, p] of all.entries()) {
    await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(p), payload: { catalogId: `fake.${[0, 1, 2, 11, 12][i]}` } });
  }
  const [room] = await db.select().from(rooms).where(eq(rooms.joinCode, code));
  return { code, host, all, roomId: room!.id };
}

function listen(code: string, s: SessionResponse) {
  const events: Array<{ type: string; data: unknown }> = [];
  const c: ClientSocket = connect(base, {
    auth: { roomCode: code, playerId: s.playerId, token: s.token },
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  sockets.push(c);
  c.on('room.state', (d) => events.push({ type: 'room.state', data: d }));
  c.on('player.private', (d) => events.push({ type: 'player.private', data: d }));
  return { c, events, ready: new Promise<void>((r) => c.on('connect', () => r())) };
}

const settle = () => new Promise((r) => setTimeout(r, 250));

describe('confidentialité : propriétaire et votes jamais exposés avant la révélation', () => {
  it('aucun événement temps réel ni réponse HTTP ne fuit avant la révélation', async () => {
    const t = await setup(4);
    const listeners = t.all.map((p) => listen(t.code, p));
    await Promise.all(listeners.map((l) => l.ready));
    await settle();
    const started = await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/start`, headers: auth(t.host) });
    expect(started.statusCode, started.body).toBe(200);
    const [round] = await db.select().from(gameRounds).where(eq(gameRounds.roomId, t.roomId)).orderBy(gameRounds.roundNumber).limit(1);
    const selections = await db.select().from(songSelections).where(eq(songSelections.roomId, t.roomId));
    await game.playbackEvent(t.roomId, t.host.playerId, { roundNumber: 1, event: 'started', durationMs: 10_000 });
    clock += 10_000;
    await game.tick(t.roomId);
    // Votes : chacun désigne un autre joueur.
    for (const [i, p] of t.all.entries()) {
      await app.inject({
        method: 'POST',
        url: `/api/rooms/${t.code}/rounds/current/vote/confirm`,
        headers: auth(p),
        payload: { guessedPlayerId: t.all[(i + 1) % 4]!.playerId },
      });
    }
    // Réponses HTTP joueur avant la révélation.
    for (const p of t.all) {
      const me = (await app.inject({ method: 'GET', url: `/api/rooms/${t.code}/me`, headers: auth(p) })).json<PrivatePlayerState>();
      // Le MDJ reçoit la référence du morceau en cours (il doit le lire), jamais son propriétaire.
      const others = selections.filter((s) => s.ownerPlayerId !== p.playerId && !(p === t.host && s.id === round!.songSelectionId));
      for (const s of others) expect(JSON.stringify(me)).not.toContain(JSON.stringify(s.appleCatalogSongId));
      expect(me.selections.every((s) => selections.find((x) => x.id === s.id)?.ownerPlayerId === p.playerId)).toBe(true);
    }
    await settle();
    // Rien avant la révélation : ni propriétaire, ni votes, ni sélections des autres.
    for (const [i, l] of listeners.entries()) {
      const me = t.all[i]!;
      for (const e of l.events) {
        const json = JSON.stringify(e.data);
        expect(json).not.toMatch(/owner|reconnectTokenHash|nicknameKey/i);
        // Le choix de vote n'apparaît que dans l'état privé de son auteur.
        if (e.type === 'room.state') expect(json).not.toMatch(/guessed/i);
        if (e.type === 'room.state') expect((e.data as PublicRoomState).game?.reveal ?? null).toBeNull();
        for (const s of selections.filter((x) => x.ownerPlayerId !== me.playerId && !(me === t.host && x.id === round!.songSelectionId))) {
          expect(json).not.toContain(JSON.stringify(s.appleCatalogSongId));
          expect(json).not.toContain(s.id);
        }
      }
    }
    // Après l'échéance : la révélation publie enfin le propriétaire.
    clock += VOTING_DURATION_MS;
    await game.tick(t.roomId);
    const after = (await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/reconnect`, payload: { playerId: t.host.playerId, token: t.host.token } })).json<SessionResponse>().room;
    expect(after.game!.reveal!.ownerId).toBe(round!.ownerPlayerId);
  });
});

describe('droits MDJ : chaque commande refusée à un joueur', () => {
  it('toutes les commandes MDJ répondent 403 pour un joueur', async () => {
    const t = await setup(4);
    const p = t.all[1]!;
    const before = [
      ['PATCH', '/settings', { songsPerPlayer: 2 }],
      ['POST', '/start', undefined],
    ] as const;
    for (const [method, path, payload] of before) {
      const r = await app.inject({ method, url: `/api/rooms/${t.code}${path}`, headers: auth(p), payload });
      expect(r.statusCode, `${method} ${path}`).toBe(403);
    }
    await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/start`, headers: auth(t.host) });
    const during = [
      '/pause',
      '/resume',
      '/rounds/current/restart',
      '/rounds/current/skip',
      `/players/${t.all[2]!.playerId}/exclude`,
      '/close',
    ];
    for (const path of during) {
      const r = await app.inject({ method: 'POST', url: `/api/rooms/${t.code}${path}`, headers: auth(p) });
      expect(r.statusCode, path).toBe(403);
    }
    const adj = await app.inject({
      method: 'POST',
      url: `/api/rooms/${t.code}/scores/adjust`,
      headers: auth(p),
      payload: { playerId: p.playerId, delta: 5, reason: 'triche' },
    });
    expect(adj.statusCode).toBe(403);
    await expect(game.playbackEvent(t.roomId, p.playerId, { roundNumber: 1, event: 'started' })).rejects.toThrow();
    // Sans session : 401.
    expect((await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/pause` })).statusCode).toBe(401);
  });
});

describe('reconnexion à chaque phase : l’état est restauré', () => {
  it('écoute, vote (choix conservé), révélation', async () => {
    const t = await setup(3);
    await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/start`, headers: auth(t.host) });
    const p = t.all[1]!;

    const reconnectState = async () => {
      const l = listen(t.code, p);
      await l.ready;
      await settle();
      l.c.disconnect();
      const state = l.events.filter((e) => e.type === 'room.state').at(-1)?.data as PublicRoomState;
      const priv = l.events.filter((e) => e.type === 'player.private').at(-1)?.data as PrivatePlayerState;
      return { state, priv };
    };

    let r = await reconnectState();
    expect(r.state.status).toBe('PLAYING');

    await game.playbackEvent(t.roomId, t.host.playerId, { roundNumber: 1, event: 'started', durationMs: 10_000 });
    clock += 10_000;
    await game.tick(t.roomId);
    await app.inject({ method: 'PUT', url: `/api/rooms/${t.code}/rounds/current/vote`, headers: auth(p), payload: { guessedPlayerId: t.host.playerId } });
    r = await reconnectState();
    expect(r.state.status).toBe('VOTING');
    expect(r.priv.currentVote).toMatchObject({ guessedPlayerId: t.host.playerId, confirmed: false });

    clock += VOTING_DURATION_MS;
    await game.tick(t.roomId);
    r = await reconnectState();
    expect(r.state.status).toBe('REVEAL');
    expect(r.state.game!.reveal).not.toBeNull();

    clock += REVEAL_DURATION_MS;
    await game.tick(t.roomId);
    r = await reconnectState();
    expect(r.state.status).toBe('INTERMISSION');
  });
});

describe('charge légère', () => {
  it('25 joueurs rejoignent et se connectent en même temps', async () => {
    const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'MDJ' } })).json<SessionResponse>();
    const joined = await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/players`, payload: { nickname: `J${i}` } }),
      ),
    );
    expect(joined.every((r) => r.statusCode === 201)).toBe(true);
    const sessions = [host, ...joined.map((r) => r.json<SessionResponse>())];
    const ls = sessions.map((s) => listen(host.room.code, s));
    await Promise.all(ls.map((l) => l.ready));
    await new Promise((r) => setTimeout(r, 800));
    const last = ls[0]!.events.filter((e) => e.type === 'room.state').at(-1)!.data as PublicRoomState;
    expect(last.players).toHaveLength(25);
    expect(last.players.every((p) => p.connected)).toBe(true);
  });
});
