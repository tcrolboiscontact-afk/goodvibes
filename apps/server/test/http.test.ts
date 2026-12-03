import type { PublicRoomState, SessionResponse } from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let closeDb: () => Promise<void>;

beforeEach(async () => {
  const t = await createTestDb();
  closeDb = t.close;
  ({ app } = await buildApp(t.db, testConfig));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

async function create(nickname = 'Tim') {
  const res = await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname } });
  expect(res.statusCode).toBe(201);
  return res.json<SessionResponse>();
}

async function join(code: string, nickname: string) {
  return app.inject({ method: 'POST', url: `/api/rooms/${code}/players`, payload: { nickname } });
}

const bearer = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });

describe('API ROOM', () => {
  it('crée une ROOM et renvoie session, lien et état public', async () => {
    const s = await create();
    expect(s.token).toBeDefined();
    expect(s.joinUrl).toBe(`http://musicover.test/r/${s.room.code}`);
    const cfg = await app.inject({ method: 'GET', url: '/api/config' });
    expect(cfg.json()).toEqual({ joinBaseUrl: 'http://musicover.test', musicSource: 'demo', musicKit: false });
    expect(s.room.players).toEqual([
      {
        id: s.playerId,
        nickname: 'Tim',
        isHost: true,
        connected: false,
        status: 'DISCONNECTED',
        // Sans photo : avatar tiré de l'identifiant du joueur (02/12/2026).
        photoUrl: expect.stringMatching(/^\/api\/avatar\/[a-z0-9_.~-]+\.webp\?v=\d+$/),
        composition: [],
        selectionComplete: false,
        isPlaying: true,
        title: null,
        nameEffect: null,
        banner: null,
        frame: null,
        podium: null,
        vip: false,
      },
    ]);
    expect(s.room.settings).toEqual({
      songsPerPlayer: 3,
      mode: 'BASIC',
      adultVariant: 'PETITE_SOIF',
      malicious: false,
      maliciousCount: 'BONUS',
      minSongsPerPlayer: 2,
      maxSongsPerPlayer: 4,
      display: 'PHONES',
    });
  });

  it('ne divulgue jamais le hash du jeton ni de champ interne', async () => {
    const s = await create();
    const joined = (await join(s.room.code, 'Léa')).json<SessionResponse>();
    const body = JSON.stringify(joined.room);
    expect(body).not.toMatch(/hash|token|nicknameKey|roomId|userId/i);
    expect(body).not.toContain(s.token!);
  });

  it('renvoie un aperçu public de la ROOM, code insensible à la casse', async () => {
    const s = await create();
    const res = await app.inject({ method: 'GET', url: `/api/rooms/${s.room.code.toLowerCase()}` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ code: s.room.code, status: 'LOBBY', registrationOpen: true, playerCount: 1 });
  });

  it('valide les entrées', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: '' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/rooms', payload: {} })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/rooms/ABC' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/rooms/ZZZZZZ' })).statusCode).toBe(404);
  });

  it('refuse les pseudos insultants ou haineux, avec un message clair', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'n4z1' } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'VALIDATION', message: 'Ce pseudo n’est pas autorisé. Choisis-en un autre.' });

    const s = await create('Tim');
    expect((await join(s.room.code, 'c o n n a r d')).statusCode).toBe(400);
    expect((await join(s.room.code, 'Nazim')).statusCode).toBe(201);
    const rename = await app.inject({
      method: 'PATCH',
      url: `/api/rooms/${s.room.code}/players/me`,
      headers: bearer(s),
      payload: { nickname: 'Hitler' },
    });
    expect(rename.statusCode).toBe(400);
  });

  it('refuse un pseudo déjà pris', async () => {
    const s = await create('Tim');
    const res = await join(s.room.code, 'tim');
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('NICKNAME_TAKEN');
  });

  it('reconnecte avec le jeton et restaure l’identité, sans renvoyer de nouveau jeton', async () => {
    const s = await create();
    const res = await app.inject({
      method: 'POST',
      url: `/api/rooms/${s.room.code}/reconnect`,
      payload: { playerId: s.playerId, token: s.token },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<SessionResponse>();
    expect(body.playerId).toBe(s.playerId);
    expect(body.token).toBeUndefined();
  });

  it('refuse une reconnexion avec un mauvais jeton', async () => {
    const s = await create();
    const other = (await join(s.room.code, 'Léa')).json<SessionResponse>();
    const res = await app.inject({
      method: 'POST',
      url: `/api/rooms/${s.room.code}/reconnect`,
      payload: { playerId: s.playerId, token: other.token },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('fermeture des inscriptions (HTTP)', () => {
  it('exige une session', async () => {
    const s = await create();
    const res = await app.inject({ method: 'POST', url: `/api/rooms/${s.room.code}/close-registration` });
    expect(res.statusCode).toBe(401);
  });

  it('refuse un joueur non MDJ', async () => {
    const s = await create();
    const p1 = (await join(s.room.code, 'A')).json<SessionResponse>();
    await join(s.room.code, 'B');
    const res = await app.inject({
      method: 'POST',
      url: `/api/rooms/${s.room.code}/close-registration`,
      headers: bearer(p1),
    });
    expect(res.statusCode).toBe(403);
  });

  it('refuse sous 3 joueurs puis accepte à 3', async () => {
    const s = await create();
    await join(s.room.code, 'A');
    const url = `/api/rooms/${s.room.code}/close-registration`;
    let res = await app.inject({ method: 'POST', url, headers: bearer(s) });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('NOT_ENOUGH_PLAYERS');
    await join(s.room.code, 'B');
    res = await app.inject({ method: 'POST', url, headers: bearer(s) });
    expect(res.statusCode).toBe(200);
    expect(res.json<PublicRoomState>().status).toBe('SELECTION');
    expect((await join(s.room.code, 'C')).statusCode).toBe(409);
  });
});
