import type { SessionResponse } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { photoAssets, players, rooms } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { RetentionService } from '../src/rooms/retention.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let db: Db;
let retention: RetentionService;
let closeDb: () => Promise<void>;
let clock = Date.now(); // les services datent l’activité avec l’horloge réelle
const HOUR = 3600_000;

beforeEach(async () => {
  clock = Date.now();
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app, retention } = await buildApp(t.db, testConfig, { now: () => new Date(clock), manualTimers: true }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

async function roomWithPhoto() {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Tim' } })).json<SessionResponse>();
  const guest = (await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/players`, payload: { nickname: 'Léa' } })).json<SessionResponse>();
  const photo = await app.inject({
    method: 'PUT',
    url: `/api/rooms/${host.room.code}/players/me/photo`,
    headers: { ...auth(guest), 'content-type': 'image/jpeg' },
    payload: JPEG,
  });
  const [room] = await db.select().from(rooms).where(eq(rooms.joinCode, host.room.code));
  return { host, guest, room: room!, photoUrl: photo.json<{ photoUrl: string }>().photoUrl };
}

describe('fermeture et purge des ROOM (PROPOSITION de rétention)', () => {
  it('fermeture par le MDJ : photos supprimées tout de suite, sessions refusées, code réutilisable', async () => {
    const { host, guest, room, photoUrl } = await roomWithPhoto();
    expect((await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/close`, headers: auth(guest) })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/close`, headers: auth(host) })).statusCode).toBe(200);
    expect(await db.select().from(photoAssets).where(eq(photoAssets.roomId, room.id))).toHaveLength(0);
    expect((await app.inject({ method: 'GET', url: photoUrl })).statusCode).toBe(404);
    const reconnect = await app.inject({
      method: 'POST',
      url: `/api/rooms/${host.room.code}/reconnect`,
      payload: { playerId: guest.playerId, token: guest.token },
    });
    expect(reconnect.statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: `/api/rooms/${host.room.code}` })).statusCode).toBe(404);
  });

  it('fermeture automatique après 24 h d’inactivité, puis suppression complète 24 h plus tard', async () => {
    const { room } = await roomWithPhoto();
    clock += 23 * HOUR;
    expect((await retention.run()).closedRoomIds).toEqual([]);
    clock += 2 * HOUR;
    expect((await retention.run()).closedRoomIds).toEqual([room.id]);
    const [closed] = await db.select().from(rooms).where(eq(rooms.id, room.id));
    expect(closed!.status).toBe('CLOSED');
    expect(await db.select().from(photoAssets).where(eq(photoAssets.roomId, room.id))).toHaveLength(0);
    // Les autres données restent 24 h après la fermeture…
    clock += 23 * HOUR;
    expect((await retention.run()).deleted).toBe(0);
    expect(await db.select().from(players).where(eq(players.roomId, room.id))).toHaveLength(2);
    // … puis tout est supprimé.
    clock += 2 * HOUR;
    expect((await retention.run()).deleted).toBe(1);
    expect(await db.select().from(rooms).where(eq(rooms.id, room.id))).toHaveLength(0);
    expect(await db.select().from(players).where(eq(players.roomId, room.id))).toHaveLength(0);
  });

  it('une partie terminée est fermée 24 h après la fin', async () => {
    const { room } = await roomWithPhoto();
    await db.update(rooms).set({ status: 'FINISHED', finishedAt: new Date(clock), lastActivityAt: new Date(clock) }).where(eq(rooms.id, room.id));
    clock += 24 * HOUR + 1;
    expect((await retention.run()).closedRoomIds).toEqual([room.id]);
  });
});
