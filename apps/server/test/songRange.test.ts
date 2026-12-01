import type { PrivatePlayerState, PublicRoomState, SessionResponse } from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let closeDb: () => Promise<void>;

beforeEach(async () => {
  const t = await createTestDb();
  closeDb = t.close;
  // Aléa déterministe et cyclique : 0, 1, 2, … modulo la borne demandée.
  let i = 0;
  ({ app } = await buildApp(t.db, testConfig, { randomInt: (max) => i++ % max, manualTimers: true }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });

async function setup(n: number) {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'P0' } })).json<SessionResponse>();
  const others: SessionResponse[] = [];
  for (let i = 1; i < n; i++) {
    others.push(
      (await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/players`, payload: { nickname: `P${i}` } })).json<SessionResponse>(),
    );
  }
  return { host, others, code: host.room.code };
}

const patch = (code: string, s: SessionResponse, payload: object) =>
  app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(s), payload });

describe('Malicieux : nombre de musiques entre un minimum et un maximum', () => {
  it('le MDJ règle min et max ; min > max refusé', async () => {
    const { host, others, code } = await setup(3);
    const ok = await patch(code, host, { malicious: true, maliciousCount: 'RANGE', minSongsPerPlayer: 2, maxSongsPerPlayer: 5 });
    expect(ok.statusCode).toBe(200);
    expect(ok.json<PublicRoomState>().settings).toMatchObject({ maliciousCount: 'RANGE', minSongsPerPlayer: 2, maxSongsPerPlayer: 5 });

    const bad = await patch(code, host, { minSongsPerPlayer: 6 });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().message).toMatch(/minimum/i);
    expect((await patch(code, host, { maxSongsPerPlayer: 1 })).statusCode).toBe(400);
    expect((await patch(code, others[0]!, { maxSongsPerPlayer: 6 })).statusCode).toBe(403);
  });

  it('chaque joueur reçoit en secret un nombre dans la plage ; réglages figés après la fermeture', async () => {
    const { host, others, code } = await setup(4);
    await patch(code, host, { malicious: true, maliciousCount: 'RANGE', minSongsPerPlayer: 2, maxSongsPerPlayer: 4 });
    expect((await app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) })).statusCode).toBe(200);

    const all = [host, ...others];
    const states = await Promise.all(
      all.map(async (s) => (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(s) })).json<PrivatePlayerState>()),
    );
    const counts = states.map((s) => s.requiredSongCount);
    for (const c of counts) {
      expect(c).toBeGreaterThanOrEqual(2);
      expect(c).toBeLessThanOrEqual(4);
    }
    expect(new Set(counts).size).toBeGreaterThan(1);
    expect(states.every((s) => !s.maliciousBonus)).toBe(true);

    // Rien dans l'état public ne révèle les nombres individuels.
    const pub = (await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: host.playerId, token: host.token } })).json<SessionResponse>().room;
    expect(JSON.stringify(pub)).not.toMatch(/requiredSongCount|maliciousBonus/);

    // Tirage effectué : plage figée ; changer songsPerPlayer ne modifie pas les nombres tirés.
    expect((await patch(code, host, { maxSongsPerPlayer: 6 })).statusCode).toBe(409);
    expect((await patch(code, host, { maliciousCount: 'BONUS' })).statusCode).toBe(409);
    expect((await patch(code, host, { songsPerPlayer: 7 })).statusCode).toBe(200);
    const after = (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(host) })).json<PrivatePlayerState>();
    expect(after.requiredSongCount).toBe(counts[0]);
  });

  it('sans mode Malicieux, la plage est ignorée', async () => {
    const { host, code } = await setup(3);
    await patch(code, host, { maliciousCount: 'RANGE', minSongsPerPlayer: 5, maxSongsPerPlayer: 6, songsPerPlayer: 2 });
    await app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) });
    const me = (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(host) })).json<PrivatePlayerState>();
    expect(me.requiredSongCount).toBe(2);
  });
});
