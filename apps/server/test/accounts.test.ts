import type { SessionResponse } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { initialNickname } from '../src/accounts/accountService.js';
import type { GoogleAuth, GoogleIdentity } from '../src/accounts/google.js';
import { userSessions, users } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let db: Db;
let closeDb: () => Promise<void>;
let identity: GoogleIdentity = { sub: 'google-123', email: 'tim@example.test', name: 'Tim Dupont' };
const exchanged: Array<{ code: string; verifier: string }> = [];

/** Google simulé : aucun appel réseau. */
const fakeGoogle: GoogleAuth = {
  start: () => ({ url: 'https://accounts.google.test/auth?x=1', state: 'etat-123', codeVerifier: 'verifier-abc' }),
  exchange: async (code, verifier) => {
    exchanged.push({ code, verifier });
    if (code === 'mauvais') throw new Error('refusé');
    return identity;
  },
};

beforeEach(async () => {
  identity = { sub: 'google-123', email: 'tim@example.test', name: 'Tim Dupont' };
  exchanged.length = 0;
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app } = await buildApp(t.db, testConfig, { google: fakeGoogle, manualTimers: true }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

function cookieValue(res: LightMyRequestResponse, name: string): string | undefined {
  return res.cookies.find((c) => c.name === name)?.value;
}

/** Parcours complet de connexion Google simulée → cookie de session + jeton CSRF. */
async function login() {
  const start = await app.inject({ method: 'GET', url: '/api/auth/google' });
  expect(start.statusCode).toBe(302);
  const oauth = cookieValue(start, 'mc_oauth')!;
  const cb = await app.inject({
    method: 'GET',
    url: '/api/auth/google/callback?code=bon-code&state=etat-123',
    cookies: { mc_oauth: oauth },
  });
  expect(cb.statusCode).toBe(302);
  expect(cb.headers.location).toBe('/compte');
  const session = cookieValue(cb, 'mc_session')!;
  const me = await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } });
  return { session, csrf: me.json<{ csrfToken: string }>().csrfToken, me };
}

describe('comptes Google (VALIDÉ 30/11)', () => {
  it('config : bouton Google disponible seulement si configuré', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/auth/config' })).json()).toEqual({ google: true, password: true });
    const t = await createTestDb();
    const { app: other } = await buildApp(t.db, testConfig, { google: null, manualTimers: true });
    expect((await other.inject({ method: 'GET', url: '/api/auth/config' })).json()).toEqual({ google: false, password: true });
    expect((await other.inject({ method: 'GET', url: '/api/auth/google' })).statusCode).toBe(404);
    await other.close();
    await t.close();
  });

  it('début du flux : redirection Google, état et vérificateur PKCE en cookie httpOnly', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/google' });
    expect(res.headers.location).toBe('https://accounts.google.test/auth?x=1');
    const c = res.cookies.find((x) => x.name === 'mc_oauth')!;
    expect(c.value).toBe('etat-123.verifier-abc');
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe('Lax');
  });

  it('retour Google : état vérifié, compte créé avec le nom Google comme pseudo initial, session httpOnly', async () => {
    const bad = await app.inject({
      method: 'GET',
      url: '/api/auth/google/callback?code=bon-code&state=autre',
      cookies: { mc_oauth: 'etat-123.verifier-abc' },
    });
    expect(bad.headers.location).toBe('/compte?erreur=connexion');
    expect(exchanged).toHaveLength(0);

    const { session, me } = await login();
    expect(exchanged).toEqual([{ code: 'bon-code', verifier: 'verifier-abc' }]);
    expect(me.json().account).toEqual({ email: 'tim@example.test', nickname: 'Tim Dupont', photoUrl: null, composition: [], equipped: { title: null, nameEffect: null, banner: null, frame: null, podium: null }, friendCode: expect.stringMatching(/^[A-Z0-9]{8}$/), username: null, hasPassword: false, googleLinked: true, picture: 'photo', pictureUrl: '/api/avatar/2.skin_2.hair_01.1.top_05.bot_01.shoe_03.-.-.-.-.webp?v=4' });
    // Seul le hash du jeton de session est stocké.
    const rows = await db.select().from(userSessions);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).not.toContain(session);
    // Reconnexion : même compte, pas de doublon.
    await login();
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it('invitation : ?room=CODE ramène dans la ROOM après Google ; valeur douteuse ignorée', async () => {
    const start = await app.inject({ method: 'GET', url: '/api/auth/google?room=abc234' });
    const oauth = cookieValue(start, 'mc_oauth')!;
    expect(oauth).toBe('etat-123.verifier-abc.ABC234');
    const cb = await app.inject({
      method: 'GET',
      url: '/api/auth/google/callback?code=bon-code&state=etat-123',
      cookies: { mc_oauth: oauth },
    });
    expect(cb.headers.location).toBe('/r/ABC234');
    expect(cookieValue(cb, 'mc_session')).toBeTruthy();

    const failed = await app.inject({
      method: 'GET',
      url: '/api/auth/google/callback?code=bon-code&state=autre',
      cookies: { mc_oauth: oauth },
    });
    expect(failed.headers.location).toBe('/r/ABC234?erreur=connexion');

    // Pas de redirection ouverte : tout ce qui n'est pas un code de ROOM valide est ignoré.
    for (const room of ['https://evil.test', '//evil.test', 'ABC23', 'ABC2340']) {
      const res = await app.inject({ method: 'GET', url: `/api/auth/google?room=${encodeURIComponent(room)}` });
      expect(cookieValue(res, 'mc_oauth')).toBe('etat-123.verifier-abc');
    }
    const forged = await app.inject({
      method: 'GET',
      url: '/api/auth/google/callback?code=bon-code&state=etat-123',
      cookies: { mc_oauth: 'etat-123.verifier-abc.evil.test' },
    });
    expect(forged.headers.location).toBe('/compte');
  });

  it('échec Google : aucun compte créé', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/google/callback?code=mauvais&state=etat-123',
      cookies: { mc_oauth: 'etat-123.verifier-abc' },
    });
    expect(res.headers.location).toBe('/compte?erreur=connexion');
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it('pseudo initial : nom Google nettoyé et tronqué, « Joueur » à défaut', () => {
    expect(initialNickname('Jean-Christophe de La Fontaine-Durand')).toHaveLength(20);
    expect(initialNickname(null)).toBe('Joueur');
    expect(initialNickname('   ')).toBe('Joueur');
    expect(initialNickname('Adolf Hitler')).toBe('Joueur');
  });

  it('modifier pseudo, photo et accessoires : CSRF exigé ; sans session 401', async () => {
    const { session, csrf } = await login();
    expect((await app.inject({ method: 'GET', url: '/api/account' })).statusCode).toBe(401);
    const noCsrf = await app.inject({ method: 'PATCH', url: '/api/account', cookies: { mc_session: session }, payload: { nickname: 'Timo' } });
    expect(noCsrf.statusCode).toBe(403);
    const headers = { 'x-csrf-token': csrf };
    expect((await app.inject({ method: 'PATCH', url: '/api/account', cookies: { mc_session: session }, headers, payload: { nickname: 'Timo' } })).statusCode).toBe(200);
    const insult = await app.inject({ method: 'PATCH', url: '/api/account', cookies: { mc_session: session }, headers, payload: { nickname: 'sale arabe' } });
    expect(insult.statusCode).toBe(400);
    expect(insult.json().message).toBe('Ce pseudo n’est pas autorisé. Choisis-en un autre.');
    expect(
      (await app.inject({ method: 'PUT', url: '/api/account/photo', cookies: { mc_session: session }, headers: { ...headers, 'content-type': 'image/jpeg' }, payload: JPEG })).statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ method: 'PUT', url: '/api/account/photo', cookies: { mc_session: session }, headers: { ...headers, 'content-type': 'image/jpeg' }, payload: Buffer.from('<svg>') })).statusCode,
    ).toBe(400);
    await app.inject({
      method: 'PUT',
      url: '/api/account/composition',
      cookies: { mc_session: session },
      headers,
      payload: { items: [{ key: 'crown', x: 0.5, y: 0.2, scale: 1, rotation: 0 }] },
    });
    const me = (await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } })).json().account;
    expect(me.nickname).toBe('Timo');
    expect(me.photoUrl).toMatch(/^\/api\/account\/photo\?v=1$/);
    expect(me.composition).toHaveLength(1);
    const photo = await app.inject({ method: 'GET', url: '/api/account/photo', cookies: { mc_session: session } });
    expect(photo.rawPayload.equals(JPEG)).toBe(true);
  });

  it('dans une ROOM : photo et accessoires du compte copiés pour la partie, profil inchangé', async () => {
    const { session, csrf } = await login();
    const headers = { 'x-csrf-token': csrf };
    await app.inject({ method: 'PUT', url: '/api/account/photo', cookies: { mc_session: session }, headers: { ...headers, 'content-type': 'image/jpeg' }, payload: JPEG });
    const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Pseudo de partie' } })).json<SessionResponse>();
    const res = await app.inject({
      method: 'POST',
      url: `/api/rooms/${host.room.code}/players/me/apply-account-profile`,
      cookies: { mc_session: session },
      headers: { ...headers, authorization: `Bearer ${host.playerId}.${host.token}` },
    });
    expect(res.json()).toEqual({ ok: true, applied: true });
    const room = (await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/reconnect`, payload: { playerId: host.playerId, token: host.token } })).json<SessionResponse>().room;
    const me = room.players[0]!;
    expect(me.nickname).toBe('Pseudo de partie');
    expect(me.photoUrl).toMatch(/^\/api\/photos\//);
    // Le profil du compte n'a pas changé.
    const acc = (await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } })).json().account;
    expect(acc.nickname).toBe('Tim Dupont');
  });

  it('déconnexion puis suppression définitive du compte et de sa photo', async () => {
    const first = await login();
    expect(
      (await app.inject({ method: 'POST', url: '/api/auth/logout', cookies: { mc_session: first.session }, headers: { 'x-csrf-token': first.csrf } })).statusCode,
    ).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: first.session } })).statusCode).toBe(401);

    const { session, csrf } = await login();
    expect((await app.inject({ method: 'DELETE', url: '/api/account', cookies: { mc_session: session } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'DELETE', url: '/api/account', cookies: { mc_session: session }, headers: { 'x-csrf-token': csrf } })).statusCode).toBe(200);
    expect(await db.select().from(users).where(eq(users.googleSub, 'google-123'))).toHaveLength(0);
    expect(await db.select().from(userSessions)).toHaveLength(0);
  });
});
