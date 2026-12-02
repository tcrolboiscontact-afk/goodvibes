import { addPasswordBodySchema, passwordSchema, registerBodySchema, usernameSchema } from '@musicover/shared';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { GoogleAuth, GoogleIdentity } from '../src/accounts/google.js';
import { users } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import { hashPassword, needsRehash, verifyPassword } from '../src/security/passwords.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let db: Db;
let closeDb: () => Promise<void>;
let identity: GoogleIdentity;

const fakeGoogle: GoogleAuth = {
  start: () => ({ url: 'https://accounts.google.test/auth?x=1', state: 'etat-123', codeVerifier: 'verifier-abc' }),
  exchange: async () => identity,
};

beforeEach(async () => {
  identity = { sub: 'google-123', email: 'tim@example.test', name: 'Tim Dupont' };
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

const cookie = (res: LightMyRequestResponse, name: string) => res.cookies.find((c) => c.name === name)?.value;

async function post(url: string, payload: unknown, extra: { session?: string; csrf?: string } = {}) {
  return app.inject({
    method: 'POST',
    url,
    payload: payload as object,
    cookies: extra.session ? { mc_session: extra.session } : {},
    headers: extra.csrf ? { 'x-csrf-token': extra.csrf } : {},
  });
}

async function me(session: string) {
  const res = await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } });
  return { status: res.statusCode, ...(res.json() as { account: Record<string, unknown>; csrfToken: string }) };
}

async function register(username = 'Tim.Music', password = 'vinyle-et-soleil') {
  const res = await post('/api/auth/register', { username, password });
  return { res, session: cookie(res, 'mc_session')! };
}

/** Flux Google simulé ; `session` : liaison depuis Mon compte (?lier=1). */
async function google(session?: string) {
  const start = await app.inject({
    method: 'GET',
    url: session ? '/api/auth/google?lier=1' : '/api/auth/google',
    cookies: session ? { mc_session: session } : {},
  });
  const oauth = cookie(start, 'mc_oauth')!;
  const cb = await app.inject({
    method: 'GET',
    url: '/api/auth/google/callback?code=bon&state=etat-123',
    cookies: { mc_oauth: oauth, ...(session ? { mc_session: session } : {}) },
  });
  return { start, cb, session: cookie(cb, 'mc_session') };
}

describe('règles identifiant et mot de passe', () => {
  it('identifiant : 3 à 20 caractères simples, filtre des pseudos appliqué', () => {
    expect(usernameSchema.parse('  Tim.Music ')).toBe('Tim.Music');
    for (const bad of ['ab', 'a'.repeat(21), 'tim music', 'timé', '...', 'connard']) {
      expect(usernameSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('mot de passe : 8 caractères minimum, pas trop courant, pas égal à l’identifiant', () => {
    expect(passwordSchema.safeParse('court').success).toBe(false);
    expect(passwordSchema.safeParse('Azertyuiop').success).toBe(false);
    expect(passwordSchema.safeParse('x'.repeat(129)).success).toBe(false);
    expect(passwordSchema.safeParse('vinyle et soleil').success).toBe(true);
    expect(registerBodySchema.safeParse({ username: 'timmusic1', password: 'TimMusic1' }).success).toBe(false);
    expect(addPasswordBodySchema.safeParse({ username: 'timmusic1', password: 'autre-chose' }).success).toBe(true);
  });

  it('hash scrypt salé : jamais le mot de passe en clair, vérification correcte', async () => {
    const h = await hashPassword('vinyle-et-soleil');
    expect(h).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(h).not.toContain('vinyle');
    expect(await hashPassword('vinyle-et-soleil')).not.toBe(h);
    expect(await verifyPassword('vinyle-et-soleil', h)).toBe(true);
    expect(await verifyPassword('vinyle-et-soleiL', h)).toBe(false);
    expect(await verifyPassword('x', 'n-importe-quoi')).toBe(false);
    expect(needsRehash(h)).toBe(false);
    expect(needsRehash('scrypt$16384$8$1$a$b')).toBe(true);
  });
});

describe('comptes sans Google (demande de Tim, 02/12)', () => {
  it('inscription : session ouverte, pseudo initial = identifiant, rien de Google', async () => {
    const { res, session } = await register();
    expect(res.statusCode).toBe(200);
    const c = res.cookies.find((x) => x.name === 'mc_session')!;
    expect(c.httpOnly).toBe(true);
    const m = await me(session);
    expect(m.account).toMatchObject({ nickname: 'Tim.Music', username: 'Tim.Music', hasPassword: true, googleLinked: false, email: null });
    const [row] = await db.select().from(users);
    expect(row!.googleSub).toBeNull();
    expect(row!.passwordHash).not.toContain('vinyle');
  });

  it('identifiant unique sans tenir compte des majuscules', async () => {
    await register('Tim.Music');
    const again = await post('/api/auth/register', { username: 'tim.music', password: 'autre-mot-de-passe' });
    expect(again.statusCode).toBe(409);
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it('inscription invalide refusée côté serveur (pas de compte créé)', async () => {
    for (const payload of [
      { username: 'ab', password: 'vinyle-et-soleil' },
      { username: 'timmusic', password: 'court' },
      { username: 'timmusic', password: '12345678' },
      { username: 'timmusic', password: 'vinyle-et-soleil', email: 'x@y.z' },
    ]) {
      expect((await post('/api/auth/register', payload)).statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it('JSON obligatoire : un formulaire d’un autre site ne peut pas connecter de force', async () => {
    await register();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: 'username=Tim.Music&password=vinyle-et-soleil',
      headers: { 'content-type': 'text/plain' },
    });
    expect(res.statusCode).toBe(400);
    expect(cookie(res, 'mc_session')).toBeUndefined();
  });

  it('connexion : identifiant sans majuscules, même message si l’identifiant ou le mot de passe est faux', async () => {
    await register();
    const ok = await post('/api/auth/login', { username: 'TIM.MUSIC', password: 'vinyle-et-soleil' });
    expect(ok.statusCode).toBe(200);
    expect((await me(cookie(ok, 'mc_session')!)).status).toBe(200);
    const wrong = await post('/api/auth/login', { username: 'Tim.Music', password: 'mauvais-mot' });
    const unknown = await post('/api/auth/login', { username: 'Personne', password: 'mauvais-mot' });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.json().message).toBe(unknown.json().message);
  });

  it('10 échecs : compte bloqué 15 minutes, même avec le bon mot de passe', async () => {
    await register();
    for (let i = 0; i < 10; i++) await post('/api/auth/login', { username: 'Tim.Music', password: `faux-${i}-mot` });
    const blocked = await post('/api/auth/login', { username: 'Tim.Music', password: 'vinyle-et-soleil' });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().message).toMatch(/Réessaie dans 15 minutes/);
    await db.update(users).set({ lockedUntil: new Date(Date.now() - 1000) });
    expect((await post('/api/auth/login', { username: 'Tim.Music', password: 'vinyle-et-soleil' })).statusCode).toBe(200);
    const [row] = await db.select().from(users);
    expect(row!.failedLogins).toBe(0);
  });

  it('changer de mot de passe : ancien exigé, CSRF exigé, autres appareils déconnectés', async () => {
    const { session } = await register();
    const other = cookie(await post('/api/auth/login', { username: 'Tim.Music', password: 'vinyle-et-soleil' }), 'mc_session')!;
    const { csrfToken } = await me(session);
    const put = (payload: object, csrf?: string) =>
      app.inject({ method: 'PUT', url: '/api/account/password', payload, cookies: { mc_session: session }, headers: csrf ? { 'x-csrf-token': csrf } : {} });
    expect((await put({ currentPassword: 'vinyle-et-soleil', newPassword: 'nouveau-disque-42' })).statusCode).toBe(403);
    expect((await put({ currentPassword: 'pas-le-bon', newPassword: 'nouveau-disque-42' }, csrfToken)).statusCode).toBe(403);
    expect((await put({ currentPassword: 'vinyle-et-soleil', newPassword: 'nouveau-disque-42' }, csrfToken)).statusCode).toBe(200);
    expect((await me(session)).status).toBe(200);
    expect((await me(other)).status).toBe(401);
    expect((await post('/api/auth/login', { username: 'Tim.Music', password: 'vinyle-et-soleil' })).statusCode).toBe(401);
    expect((await post('/api/auth/login', { username: 'Tim.Music', password: 'nouveau-disque-42' })).statusCode).toBe(200);
  });
});

describe('liaison Google', () => {
  it('compte sans Google → lier Google : même compte ensuite avec Google ou le mot de passe', async () => {
    const { session } = await register();
    const { start, cb } = await google(session);
    expect(start.statusCode).toBe(302);
    expect(cb.headers.location).toBe('/compte?onglet=compte&google=lie');
    expect((await me(session)).account).toMatchObject({ googleLinked: true, hasPassword: true, email: 'tim@example.test' });
    // Connexion Google ensuite : le compte existant, pas un nouveau.
    const viaGoogle = await google();
    expect(viaGoogle.cb.headers.location).toBe('/compte');
    expect((await me(viaGoogle.session!)).account).toMatchObject({ username: 'Tim.Music' });
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it('un compte Google déjà utilisé par un autre compte ne peut pas être lié', async () => {
    await google(); // crée un compte Google
    const { session } = await register();
    const { cb } = await google(session);
    expect(cb.headers.location).toBe('/compte?onglet=compte&erreur=google-deja-utilise');
    expect((await me(session)).account).toMatchObject({ googleLinked: false });
  });

  it('liaison sans session : renvoyée vers la connexion ; session changée entre-temps : refusée', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/google?lier=1' });
    expect(res.headers.location).toBe('/compte?erreur=connexion');
    const a = await register('compte.a');
    const b = await register('compte.b');
    const start = await app.inject({ method: 'GET', url: '/api/auth/google?lier=1', cookies: { mc_session: a.session } });
    const cb = await app.inject({
      method: 'GET',
      url: '/api/auth/google/callback?code=bon&state=etat-123',
      cookies: { mc_oauth: cookie(start, 'mc_oauth')!, mc_session: b.session },
    });
    expect(cb.headers.location).toBe('/compte?onglet=compte&erreur=liaison');
    expect((await me(a.session)).account).toMatchObject({ googleLinked: false });
    expect((await me(b.session)).account).toMatchObject({ googleLinked: false });
  });

  it('compte Google → ajouter un mot de passe, puis délier Google', async () => {
    const { session } = await google();
    const { csrfToken } = await me(session!);
    const h = { 'x-csrf-token': csrfToken };
    // Sans mot de passe, délier Google rendrait le compte inaccessible.
    expect((await app.inject({ method: 'DELETE', url: '/api/account/google', cookies: { mc_session: session! }, headers: h })).statusCode).toBe(409);
    const add = await app.inject({
      method: 'POST',
      url: '/api/account/password',
      payload: { username: 'tim.google', password: 'vinyle-et-soleil' },
      cookies: { mc_session: session! },
      headers: h,
    });
    expect(add.statusCode).toBe(200);
    expect((await post('/api/auth/login', { username: 'tim.google', password: 'vinyle-et-soleil' })).statusCode).toBe(200);
    // Un seul mot de passe à la fois : la modification passe par le changement de mot de passe.
    const again = await app.inject({
      method: 'POST',
      url: '/api/account/password',
      payload: { username: 'tim.autre', password: 'autre-mot-de-passe' },
      cookies: { mc_session: session! },
      headers: h,
    });
    expect(again.statusCode).toBe(409);
    expect((await app.inject({ method: 'DELETE', url: '/api/account/google', cookies: { mc_session: session! }, headers: h })).statusCode).toBe(200);
    expect((await me(session!)).account).toMatchObject({ googleLinked: false, hasPassword: true, email: null });
  });
});
