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
  // Tirage déterministe pour le mode Malicieux.
  ({ app } = await buildApp(t.db, testConfig, { randomInt: () => 0 }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });

async function setup(n = 3) {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'P0' } })).json<SessionResponse>();
  const others: SessionResponse[] = [];
  for (let i = 1; i < n; i++) {
    others.push(
      (
        await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/players`, payload: { nickname: `P${i}` } })
      ).json<SessionResponse>(),
    );
  }
  return { host, others, code: host.room.code };
}

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

async function closeReg(code: string, host: SessionResponse) {
  const r = await app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) });
  expect(r.statusCode).toBe(200);
}

async function search(code: string, s: SessionResponse, term: string) {
  const r = await app.inject({
    method: 'GET',
    url: `/api/rooms/${code}/catalog/search?term=${encodeURIComponent(term)}`,
    headers: auth(s),
  });
  return r;
}

describe('photo', () => {
  it('accepte une image JPEG et l’expose via une URL', async () => {
    const { host, code } = await setup(1);
    const up = await app.inject({
      method: 'PUT',
      url: `/api/rooms/${code}/players/me/photo`,
      headers: { ...auth(host), 'content-type': 'image/jpeg' },
      payload: JPEG,
    });
    expect(up.statusCode).toBe(200);
    const { photoUrl } = up.json<{ photoUrl: string }>();
    const img = await app.inject({ method: 'GET', url: photoUrl });
    expect(img.statusCode).toBe(200);
    expect(img.headers['content-type']).toBe('image/jpeg');
    expect(img.headers['x-content-type-options']).toBe('nosniff');
    expect(img.rawPayload.equals(JPEG)).toBe(true);
  });

  it('vérifie le type réel, pas l’en-tête', async () => {
    const { host, code } = await setup(1);
    const up = await app.inject({
      method: 'PUT',
      url: `/api/rooms/${code}/players/me/photo`,
      headers: { ...auth(host), 'content-type': 'image/jpeg' },
      payload: Buffer.from('<svg onload=alert(1)>'),
    });
    expect(up.statusCode).toBe(400);
    expect(up.json().error).toBe('INVALID_PHOTO');
  });

  it('refuse une image trop lourde', async () => {
    const { host, code } = await setup(1);
    const big = Buffer.concat([JPEG, Buffer.alloc(600 * 1024)]);
    const up = await app.inject({
      method: 'PUT',
      url: `/api/rooms/${code}/players/me/photo`,
      headers: { ...auth(host), 'content-type': 'image/jpeg' },
      payload: big,
    });
    expect(up.statusCode).toBe(413);
  });

  it('remplace l’ancienne photo et la supprime', async () => {
    const { host, code } = await setup(1);
    const put = (payload: Buffer, type: string) =>
      app.inject({
        method: 'PUT',
        url: `/api/rooms/${code}/players/me/photo`,
        headers: { ...auth(host), 'content-type': type },
        payload,
      });
    const first = (await put(JPEG, 'image/jpeg')).json<{ photoUrl: string }>().photoUrl;
    const second = (await put(PNG, 'image/png')).json<{ photoUrl: string }>().photoUrl;
    expect((await app.inject({ method: 'GET', url: first })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: second })).statusCode).toBe(200);
  });

  it('enregistre les accessoires et refuse un accessoire inconnu', async () => {
    const { host, code } = await setup(1);
    const url = `/api/rooms/${code}/players/me/composition`;
    const ok = await app.inject({
      method: 'PUT',
      url,
      headers: auth(host),
      payload: { items: [{ key: 'crown', x: 0.5, y: 0.1, scale: 1, rotation: 0 }] },
    });
    expect(ok.statusCode).toBe(200);
    const state = (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(host) })).json();
    expect(state.playerId).toBe(host.playerId);
    const bad = await app.inject({
      method: 'PUT',
      url,
      headers: auth(host),
      payload: { items: [{ key: 'inconnu', x: 0.5, y: 0.1, scale: 1, rotation: 0 }] },
    });
    expect(bad.statusCode).toBe(400);
  });
});

describe('pseudo', () => {
  it('modifiable avant lancement, unique dans la ROOM', async () => {
    const { host, others, code } = await setup(2);
    const url = `/api/rooms/${code}/players/me`;
    expect((await app.inject({ method: 'PATCH', url, headers: auth(others[0]!), payload: { nickname: 'p0' } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'PATCH', url, headers: auth(others[0]!), payload: { nickname: 'Zoé' } })).statusCode).toBe(200);
    const preview = await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: host.playerId, token: host.token } });
    expect(preview.json<SessionResponse>().room.players.map((p) => p.nickname)).toEqual(['P0', 'Zoé']);
  });
});

describe('réglages MDJ', () => {
  it('réservés au MDJ et validés', async () => {
    const { host, others, code } = await setup(2);
    const url = `/api/rooms/${code}/settings`;
    expect((await app.inject({ method: 'PATCH', url, headers: auth(others[0]!), payload: { songsPerPlayer: 2 } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PATCH', url, headers: auth(host), payload: { songsPerPlayer: 0 } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PATCH', url, headers: auth(host), payload: { mode: 'AUTRE' } })).statusCode).toBe(400);
    const ok = await app.inject({ method: 'PATCH', url, headers: auth(host), payload: { songsPerPlayer: 2, mode: 'ADULT' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json<PublicRoomState>().settings).toMatchObject({ songsPerPlayer: 2, mode: 'ADULT' });
  });

  it('le mode Malicieux ne change plus après la fermeture des inscriptions', async () => {
    const { host, code } = await setup(3);
    await closeReg(code, host);
    const r = await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { malicious: true } });
    expect(r.statusCode).toBe(409);
  });
});

describe('mode Malicieux', () => {
  it.each([
    [3, 1],
    [4, 1],
    [6, 2],
  ])('%i joueurs → %i tiré(s), connu de lui seul', async (n, expected) => {
    const { host, others, code } = await setup(n);
    await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { malicious: true, songsPerPlayer: 2 } });
    await closeReg(code, host);
    const all = [host, ...others];
    const states = await Promise.all(
      all.map(async (s) => (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(s) })).json<PrivatePlayerState>()),
    );
    expect(states.filter((s) => s.maliciousBonus)).toHaveLength(expected);
    for (const s of states) expect(s.requiredSongCount).toBe(s.maliciousBonus ? 3 : 2);

    // L'état public ne laisse rien deviner.
    const pub = (await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: host.playerId, token: host.token } })).json<SessionResponse>().room;
    expect(JSON.stringify(pub)).not.toMatch(/malicious(Bonus|Selected)|requiredSongCount/i);
  });
});

describe('sélection musicale', () => {
  it('recherche : réservée aux joueurs, morceaux sans extrait masqués', async () => {
    const { host, code } = await setup(1);
    expect((await app.inject({ method: 'GET', url: `/api/rooms/${code}/catalog/search?term=a` })).statusCode).toBe(401);
    const r = (await search(code, host, 'Lunes Rousses')).json<{ results: { catalogId: string }[] }>();
    // fake.3 (« Ciel de Craie ») n'a pas d'extrait.
    expect(r.results.map((x) => x.catalogId)).toEqual(['fake.0', 'fake.1', 'fake.2']);
  });

  it('ajout, doublon interdit, limite, retrait et autorisation du même morceau chez un autre joueur', async () => {
    const { host, others, code } = await setup(3);
    await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { songsPerPlayer: 2 } });

    // Avant fermeture des inscriptions : pas de sélection.
    const early = await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(host), payload: { catalogId: 'fake.0' } });
    expect(early.statusCode).toBe(409);

    await closeReg(code, host);
    const add = (s: SessionResponse, catalogId: string) =>
      app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(s), payload: { catalogId } });

    expect((await add(host, 'fake.0')).statusCode).toBe(201);
    expect((await add(host, 'fake.0')).json().error).toBe('DUPLICATE_SONG');
    expect((await add(host, 'fake.3')).json().error).toBe('SONG_UNAVAILABLE');
    expect((await add(host, 'inexistant')).json().error).toBe('SONG_UNAVAILABLE');
    const full = await add(host, 'fake.1');
    expect(full.statusCode).toBe(201);
    expect(full.json<PrivatePlayerState>().selections.map((s) => s.title)).toEqual(['Néon sur la Seine', 'Minuit Velours']);
    expect((await add(host, 'fake.2')).json().error).toBe('SELECTION_FULL');

    // Même morceau chez un autre joueur : autorisé.
    expect((await add(others[0]!, 'fake.0')).statusCode).toBe(201);

    // Un joueur ne peut pas supprimer la sélection d'un autre.
    const hostSel = (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(host) })).json<PrivatePlayerState>().selections;
    const steal = await app.inject({ method: 'DELETE', url: `/api/rooms/${code}/songs/${hostSel[0]!.id}`, headers: auth(others[0]!) });
    expect(steal.statusCode).toBe(404);

    const del = await app.inject({ method: 'DELETE', url: `/api/rooms/${code}/songs/${hostSel[0]!.id}`, headers: auth(host) });
    expect(del.json<PrivatePlayerState>().selections).toHaveLength(1);
  });

  it('l’état public indique seulement si la sélection est complète, sans propriétaire ni titre', async () => {
    const { host, code } = await setup(3);
    await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { songsPerPlayer: 1 } });
    await closeReg(code, host);
    await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(host), payload: { catalogId: 'fake.0' } });
    const pub = (await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: host.playerId, token: host.token } })).json<SessionResponse>().room;
    expect(pub.players.find((p) => p.id === host.playerId)?.selectionComplete).toBe(true);
    const json = JSON.stringify(pub);
    expect(json).not.toContain('Néon sur la Seine');
    expect(json).not.toContain('fake.0');
    expect(json).not.toMatch(/owner/i);
  });

  it('changer le nombre de musiques pendant la sélection met à jour le nombre requis', async () => {
    const { host, code } = await setup(3);
    await closeReg(code, host);
    await app.inject({ method: 'PATCH', url: `/api/rooms/${code}/settings`, headers: auth(host), payload: { songsPerPlayer: 5 } });
    const me = (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(host) })).json<PrivatePlayerState>();
    expect(me.requiredSongCount).toBe(5);
  });
});
