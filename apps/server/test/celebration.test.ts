import type { SessionResponse } from '@musicover/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { AppleMusicCatalog } from '../src/apple-music/catalog.js';
import { createTestDb, testConfig } from './helpers.js';

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

async function start(catalog?: AppleMusicCatalog) {
  const t = await createTestDb();
  const { app } = await buildApp(t.db, testConfig, { ...(catalog ? { catalog } : {}), randomInt: () => 0 });
  await app.ready();
  cleanups.push(async () => {
    await app.close();
    await t.close();
  });
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'MDJ' } })).json<SessionResponse>();
  const guest = (await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/players`, payload: { nickname: 'J' } })).json<SessionResponse>();
  const get = (s: SessionResponse) =>
    app.inject({ method: 'GET', url: `/api/rooms/${host.room.code}/celebration`, headers: { authorization: `Bearer ${s.playerId}.${s.token}` } });
  return { host, guest, get };
}

describe('musique de fête de fin de partie', () => {
  it('réservée au MDJ ; extrait Apple réel choisi dans la liste', async () => {
    const calls: string[] = [];
    const catalog: AppleMusicCatalog = {
      mode: 'itunes',
      search: async (term) => {
        calls.push(term);
        return [{ catalogId: '42', title: 'One More Time', artistName: 'Daft Punk', albumName: 'Discovery', artworkUrl: null, previewDurationMs: null }];
      },
      getSong: async () => ({
        catalogId: '42',
        title: 'One More Time',
        artistName: 'Daft Punk',
        albumName: 'Discovery',
        artworkUrl: null,
        previewUrl: 'https://audio.example/p.m4a',
        previewDurationMs: null,
      }),
    };
    const { host, guest, get } = await start(catalog);
    expect((await get(guest)).statusCode).toBe(403);
    const r = await get(host);
    expect(r.json()).toEqual({ track: { title: 'One More Time', artistName: 'Daft Punk', previewUrl: 'https://audio.example/p.m4a' } });
    expect(calls).toEqual(['Daft Punk One More Time']);
  });

  it('hors ligne ou sans extrait : aucune musique', async () => {
    const offline: AppleMusicCatalog = {
      mode: 'itunes',
      search: async () => {
        throw new Error('réseau');
      },
      getSong: async () => null,
    };
    const s = await start(offline);
    expect((await s.get(s.host)).json()).toEqual({ track: null });
    // Catalogue de démo : extraits simulés, donc rien à jouer.
    const demo = await start();
    expect((await demo.get(demo.host)).json()).toEqual({ track: null });
  });
});
