import type {
  AckResponse,
  ClientToServerEvents,
  EmoteAck,
  EmoteConfig,
  EmoteShown,
  RoomStatus,
  ServerToClientEvents,
  SessionResponse,
} from '@musicover/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { players as playersTable, roomEvents, rooms, userCosmetics, users } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import { createTestDb, testConfig } from './helpers.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let app: FastifyInstance;
let db: Db;
let closeDb: () => Promise<void>;
let baseUrl: string;
/** Horloge contrôlée : l'anti-flood ne dépend pas du temps réel des tests. */
let clock = Date.parse('2026-12-01T20:00:00Z');
const clients: ClientSocket[] = [];

beforeEach(async () => {
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app } = await buildApp(t.db, testConfig, { now: () => new Date(clock), manualTimers: true }));
  await app.listen({ port: 0, host: '127.0.0.1' });
  baseUrl = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await app.close();
  await closeDb();
});

async function post<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(baseUrl + url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function open(s: SessionResponse): Promise<{ socket: ClientSocket; config: EmoteConfig; shown: EmoteShown[] }> {
  const socket: ClientSocket = connect(baseUrl, {
    auth: { roomCode: s.room.code, playerId: s.playerId, token: s.token },
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  clients.push(socket);
  const shown: EmoteShown[] = [];
  socket.on('emote.shown', (e) => shown.push(e));
  const config = await new Promise<EmoteConfig>((r) => socket.once('emote.config', r));
  return { socket, config, shown };
}

const send = (c: ClientSocket, emote: unknown) =>
  new Promise<EmoteAck>((r) => c.emit('emote.send', { emote } as never, r));
const toggle = (c: ClientSocket, enabled: boolean) =>
  new Promise<AckResponse>((r) => c.emit('emote.toggle', { enabled }, r));
const settle = () => new Promise((r) => setTimeout(r, 100));

async function setup() {
  const host = await post<SessionResponse>('/api/rooms', { nickname: 'Tim' });
  const lea = await post<SessionResponse>(`/api/rooms/${host.room.code}/players`, { nickname: 'Léa' });
  const roomId = (await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.joinCode, host.room.code)))[0]!.id;
  const setStatus = (status: RoomStatus) => db.update(rooms).set({ status }).where(eq(rooms.id, roomId));
  return { host, lea, roomId, setStatus };
}

describe('emotes en direct', () => {
  it('relaie une emote à toute la ROOM pendant la partie, sans rien stocker', async () => {
    const { host, lea, roomId, setStatus } = await setup();
    const h = await open(host);
    const l = await open(lea);
    expect(h.config).toEqual({ enabled: true });

    expect(await send(l.socket, 'fire')).toMatchObject({ ok: false, error: 'INVALID_STATE' });
    await setStatus('VOTING');
    expect(await send(l.socket, 'fire')).toEqual({ ok: true });
    await settle();
    expect(h.shown).toHaveLength(1);
    expect(h.shown[0]).toMatchObject({ playerId: lea.playerId, emote: 'fire' });
    expect(l.shown).toHaveLength(1);
    // Aucune trace en base (seules les commandes MDJ sont journalisées).
    const events = await db.select().from(roomEvents).where(eq(roomEvents.roomId, roomId));
    expect(events.some((e) => e.eventType.startsWith('emote'))).toBe(false);
  });

  it('refuse une emote inconnue ou un message mal formé', async () => {
    const { lea, setStatus } = await setup();
    await setStatus('PLAYING');
    const l = await open(lea);
    expect(await send(l.socket, 'bomb')).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await send(l.socket, { $gt: '' })).toMatchObject({ ok: false, error: 'VALIDATION' });
  });

  it('limite le débit par joueur puis laisse repartir après le délai', async () => {
    const { host, lea, setStatus } = await setup();
    await setStatus('REVEAL');
    const h = await open(host);
    const l = await open(lea);
    for (let i = 0; i < 3; i++) expect(await send(l.socket, 'clap')).toEqual({ ok: true });
    const refused = await send(l.socket, 'clap');
    expect(refused).toMatchObject({ ok: false, error: 'RATE_LIMITED' });
    expect(refused.ok === false && refused.retryAfterMs).toBeGreaterThan(0);
    // Un autre joueur n'est pas pénalisé.
    expect(await send(h.socket, 'clap')).toEqual({ ok: true });
    clock += refused.ok === false ? refused.retryAfterMs! : 0;
    expect(await send(l.socket, 'clap')).toEqual({ ok: true });
    await settle();
    expect(h.shown).toHaveLength(5);
  });

  it('plafonne le débit global de la ROOM', async () => {
    const { host, setStatus } = await setup();
    const players = [];
    for (let i = 0; i < 5; i++) {
      players.push(await open(await post<SessionResponse>(`/api/rooms/${host.room.code}/players`, { nickname: `J${i}` })));
    }
    await setStatus('PLAYING');
    const acks: EmoteAck[] = [];
    for (const p of players) for (let i = 0; i < 3; i++) acks.push(await send(p.socket, 'laugh'));
    expect(acks.filter((a) => a.ok)).toHaveLength(12);
    expect(acks.at(-1)).toMatchObject({ ok: false, error: 'RATE_LIMITED' });
  });

  it('le MDJ peut couper et rétablir les emotes ; commande journalisée', async () => {
    const { host, lea, roomId, setStatus } = await setup();
    await setStatus('VOTING');
    const h = await open(host);
    const l = await open(lea);

    expect(await toggle(l.socket, false)).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    const configSeen = new Promise<EmoteConfig>((r) => l.socket.once('emote.config', r));
    expect(await toggle(h.socket, false)).toEqual({ ok: true });
    expect(await configSeen).toEqual({ enabled: false });
    expect(await send(l.socket, 'love')).toMatchObject({ ok: false, error: 'EMOTES_DISABLED' });

    // Un nouvel appareil (reconnexion) reçoit l'état courant.
    const again = await open(lea);
    expect(again.config).toEqual({ enabled: false });

    expect(await toggle(h.socket, true)).toEqual({ ok: true });
    expect(await send(l.socket, 'love')).toEqual({ ok: true });
    const logged = await db
      .select()
      .from(roomEvents)
      .where(and(eq(roomEvents.roomId, roomId), eq(roomEvents.eventType, 'emotes.toggled')));
    expect(logged.map((e) => e.payload)).toEqual([{ enabled: false }, { enabled: true }]);
  });

  it('emotes de boutique : réservées aux comptes qui les possèdent (contrôle serveur)', async () => {
    const { host, lea, setStatus } = await setup();
    await setStatus('PLAYING');
    // Léa joue connectée à un compte qui a acheté « cool » ; l'hôte est invité.
    const [user] = await db.insert(users).values({ googleSub: 'g-lea', friendCode: 'LEA00001' }).returning();
    await db.update(playersTable).set({ userId: user!.id }).where(eq(playersTable.id, lea.playerId));
    await db.insert(userCosmetics).values({ userId: user!.id, kind: 'emote', key: 'cool' });
    const h = await open(host);
    const l = await open(lea);
    expect(await send(h.socket, 'cool')).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    expect(await send(l.socket, 'cool')).toEqual({ ok: true });
    // Possédée par personne ici : refusée, même pour un compte.
    expect(await send(l.socket, 'diamond')).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    // Emote de base : toujours permise.
    expect(await send(h.socket, 'fire')).toEqual({ ok: true });
    await settle();
    expect(h.shown.map((e) => e.emote)).toEqual(['cool', 'fire']);
  });

  it('créateur : toutes les emotes de boutique', async () => {
    const { lea, setStatus } = await setup();
    await setStatus('PLAYING');
    const [user] = await db.insert(users).values({ googleSub: 'g-createur', friendCode: 'F03B6785' }).returning();
    await db.update(playersTable).set({ userId: user!.id }).where(eq(playersTable.id, lea.playerId));
    const l = await open(lea);
    expect(await send(l.socket, 'diamond')).toEqual({ ok: true });
  });
});
