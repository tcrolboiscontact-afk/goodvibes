import type { AccountAchievements, FriendProfile, FriendsOverview, SessionResponse, ShopState } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import { CREATOR_WALLET } from '../src/accounts/creators.js';
import { users } from '../src/db/schema.js';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { GoogleAuth, GoogleIdentity } from '../src/accounts/google.js';
import type { Db } from '../src/db/types.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let db: Db;
let closeDb: () => Promise<void>;
let identity: GoogleIdentity;
let clock = Date.parse('2026-12-01T18:00:00Z');

const fakeGoogle: GoogleAuth = {
  start: () => ({ url: 'https://accounts.google.test/auth', state: 'etat', codeVerifier: 'verif' }),
  exchange: async () => identity,
};

beforeEach(async () => {
  clock = Date.parse('2026-12-01T18:00:00Z');
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  ({ app } = await buildApp(t.db, testConfig, { google: fakeGoogle, manualTimers: true, now: () => new Date(clock) }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

interface User {
  session: string;
  csrf: string;
  code: string;
  id?: string;
}

async function login(sub: string, name: string): Promise<User> {
  identity = { sub, email: `${sub}@example.test`, name };
  const start = await app.inject({ method: 'GET', url: '/api/auth/google' });
  const oauth = start.cookies.find((c) => c.name === 'mc_oauth')!.value;
  const cb = await app.inject({ method: 'GET', url: '/api/auth/google/callback?code=x&state=etat', cookies: { mc_oauth: oauth } });
  const session = cb.cookies.find((c) => c.name === 'mc_session')!.value;
  const me = (await app.inject({ method: 'GET', url: '/api/account', cookies: { mc_session: session } })).json();
  return { session, csrf: me.csrfToken, code: me.account.friendCode };
}

const call = (u: User, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object, extra: Record<string, string> = {}) =>
  app.inject({ method, url, cookies: { mc_session: u.session }, headers: { 'x-csrf-token': u.csrf, ...extra }, payload });
const overview = async (u: User) => (await call(u, 'GET', '/api/friends')).json<FriendsOverview>();

async function befriend(a: User, b: User) {
  expect((await call(a, 'POST', '/api/friends/requests', { code: b.code })).json()).toEqual({ status: 'PENDING' });
  const req = (await overview(b)).incoming[0]!;
  expect((await call(b, 'POST', `/api/friends/requests/${req.id}/accept`)).statusCode).toBe(200);
  a.id = req.userId;
  b.id = (await overview(a)).friends[0]!.userId;
}

describe('amis (demande de Tim, 01/12/2026)', () => {
  it('code ami unique de 8 caractères ; demande, acceptation, liste des deux côtés', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    expect(tim.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(tim.code).not.toBe(riann.code);

    // Code tapé avec un tiret et en minuscules : accepté.
    const formatted = `${riann.code.slice(0, 4)}-${riann.code.slice(4)}`.toLowerCase();
    expect((await call(tim, 'POST', '/api/friends/requests', { code: formatted })).json()).toEqual({ status: 'PENDING' });
    expect((await overview(tim)).outgoing).toHaveLength(1);
    const incoming = (await overview(riann)).incoming;
    expect(incoming).toHaveLength(1);
    expect(incoming[0]!.nickname).toBe('Tim');

    expect((await call(riann, 'POST', `/api/friends/requests/${incoming[0]!.id}/accept`)).statusCode).toBe(200);
    expect((await overview(tim)).friends.map((f) => f.nickname)).toEqual(['Riann']);
    expect((await overview(riann)).friends.map((f) => f.nickname)).toEqual(['Tim']);
    expect((await call(tim, 'POST', '/api/friends/requests', { code: riann.code })).statusCode).toBe(409);
  });

  it('erreurs : code inconnu, mauvais format, son propre code ; CSRF exigé', async () => {
    const tim = await login('g-tim', 'Tim');
    expect((await call(tim, 'POST', '/api/friends/requests', { code: 'ZZZZZZZZ' })).statusCode).toBe(404);
    expect((await call(tim, 'POST', '/api/friends/requests', { code: 'abc' })).statusCode).toBe(400);
    expect((await call(tim, 'POST', '/api/friends/requests', { code: tim.code })).statusCode).toBe(400);
    const noCsrf = await app.inject({ method: 'POST', url: '/api/friends/requests', cookies: { mc_session: tim.session }, payload: { code: 'ZZZZZZZZ' } });
    expect(noCsrf.statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/api/friends' })).statusCode).toBe(401);
  });

  it('demandes croisées : la seconde accepte directement ; refus et retrait', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    await call(tim, 'POST', '/api/friends/requests', { code: riann.code });
    expect((await call(riann, 'POST', '/api/friends/requests', { code: tim.code })).json()).toEqual({ status: 'ACCEPTED' });
    const friendId = (await overview(tim)).friends[0]!.userId;
    expect((await call(tim, 'DELETE', `/api/friends/${friendId}`)).statusCode).toBe(200);
    expect((await overview(riann)).friends).toHaveLength(0);

    await call(tim, 'POST', '/api/friends/requests', { code: riann.code });
    const req = (await overview(riann)).incoming[0]!;
    await call(riann, 'DELETE', `/api/friends/requests/${req.id}`);
    expect((await overview(tim)).outgoing).toHaveLength(0);
  });

  it('présence : en ligne puis hors ligne ; en partie avec le code de la ROOM', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    await befriend(tim, riann);
    expect((await overview(tim)).friends[0]!.presence).toBe('online');
    clock += 5 * 60_000;
    await overview(tim);
    expect((await overview(tim)).friends[0]!.presence).toBe('offline');

    // Riann crée une ROOM avec son compte : « en partie », ROOM rejoignable.
    const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Riann' } })).json<SessionResponse>();
    await call(riann, 'POST', `/api/rooms/${host.room.code}/players/me/apply-account-profile`, undefined, { authorization: `Bearer ${host.playerId}.${host.token}` });
    await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/reconnect`, payload: { playerId: host.playerId, token: host.token } });
    // Le statut « connecté » vient du socket ; on le simule en base.
    const { players } = await import('../src/db/schema.js');
    const { eq } = await import('drizzle-orm');
    await db.update(players).set({ status: 'CONNECTED' }).where(eq(players.id, host.playerId));
    const f = (await overview(tim)).friends[0]!;
    expect(f.presence).toBe('in_game');
    expect(f.room).toEqual({ code: host.room.code, joinable: true });
  });

  it('profil d’un ami : stats et succès, refusé à un inconnu', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    const other = await login('g-autre', 'Autre');
    await befriend(tim, riann);
    const profile = (await call(tim, 'GET', `/api/friends/${riann.id}`)).json<FriendProfile>();
    expect(profile.friend.nickname).toBe('Riann');
    expect(profile.stats.gamesPlayed).toBe(0);
    expect(profile.achievements.achievements.length).toBeGreaterThan(0);
    expect(profile.friendCode).toBe(riann.code);
    expect((await call(other, 'GET', `/api/friends/${riann.id}`)).statusCode).toBe(403);
    expect((await call(other, 'GET', `/api/friends/${riann.id}/photo`)).statusCode).toBe(403);
    expect((await call(tim, 'GET', '/api/friends/pas-un-uuid')).statusCode).toBe(400);
  });

  it('invitation dans une ROOM : amis seulement, visible par l’invité, effacée quand il entre', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    await befriend(tim, riann);
    const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Tim' } })).json<SessionResponse>();
    const auth = { authorization: `Bearer ${host.playerId}.${host.token}` };

    expect((await call(tim, 'POST', `/api/rooms/${host.room.code}/invitations`, { userId: riann.id }, auth)).statusCode).toBe(200);
    expect((await call(tim, 'GET', `/api/rooms/${host.room.code}/invitations`, undefined, auth)).json()).toEqual({ invited: [riann.id] });
    const inv = (await overview(riann)).invitations;
    expect(inv).toEqual([expect.objectContaining({ roomCode: host.room.code, fromNickname: 'Tim' })]);

    // Pas ami (ici, soi-même) : refusé.
    expect((await call(tim, 'POST', `/api/rooms/${host.room.code}/invitations`, { userId: tim.id! }, auth)).statusCode).toBe(403);

    // Riann entre dans la ROOM avec son compte : l'invitation disparaît.
    const guest = (await app.inject({ method: 'POST', url: `/api/rooms/${host.room.code}/players`, payload: { nickname: 'Riann' } })).json<SessionResponse>();
    await call(riann, 'POST', `/api/rooms/${host.room.code}/players/me/apply-account-profile`, undefined, { authorization: `Bearer ${guest.playerId}.${guest.token}` });
    expect((await overview(riann)).invitations).toHaveLength(0);
    // Déjà dans la ROOM : nouvelle invitation refusée.
    expect((await call(tim, 'POST', `/api/rooms/${host.room.code}/invitations`, { userId: riann.id }, auth)).statusCode).toBe(409);
  });

  it('invitation expirée : plus affichée', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    await befriend(tim, riann);
    const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'Tim' } })).json<SessionResponse>();
    await call(tim, 'POST', `/api/rooms/${host.room.code}/invitations`, { userId: riann.id }, { authorization: `Bearer ${host.playerId}.${host.token}` });
    clock += 16 * 60_000;
    expect((await overview(riann)).invitations).toHaveLength(0);
  });

  it('créateurs : tout débloqué, gros soldes, titre et effet cachés ; collection visible des amis', async () => {
    const tim = await login('g-tim', 'Tim');
    const riann = await login('g-riann', 'Riann');
    // Le rôle vient du code ami, attribué par le serveur : on simule le compte de Tim.
    await db.update(users).set({ friendCode: '7E095153' }).where(eq(users.friendCode, tim.code));
    tim.code = '7E095153';
    await befriend(tim, riann);

    const shop = (await call(tim, 'GET', '/api/account/shop')).json<ShopState>();
    expect(shop.wallet.gold).toBeGreaterThanOrEqual(CREATOR_WALLET.gold);
    expect(shop.wallet.diamond).toBeGreaterThanOrEqual(CREATOR_WALLET.diamond);
    expect(shop.owned).toEqual(expect.arrayContaining(['title:creator', 'nameEffect:creator', 'podium:supernova', 'frame:laurel']));
    const ach = (await call(tim, 'GET', '/api/account/achievements')).json<AccountAchievements>();
    expect(ach.achievements.every((a) => a.unlockedAt)).toBe(true);
    const equip = (u: User, body: object) => app.inject({ method: 'PUT', url: '/api/account/cosmetics', cookies: { mc_session: u.session }, headers: { 'x-csrf-token': u.csrf }, payload: body });
    expect((await equip(tim, { title: 'creator', nameEffect: 'creator', frame: 'diamond_core' })).statusCode).toBe(200);

    // Un autre compte : rien de caché, ni à voir, ni à acheter, ni à équiper.
    const other = (await call(riann, 'GET', '/api/account/shop')).json<ShopState>();
    expect(other.wallet).toEqual({ gold: 0, diamond: 0 });
    expect(other.owned).not.toContain('title:creator');
    expect((await call(riann, 'POST', '/api/account/shop/purchase', { kind: 'title', key: 'creator' })).statusCode).toBe(403);
    expect((await equip(riann, { title: 'creator' })).statusCode).toBe(403);

    // Profil d'ami : collection et équipement.
    const profile = (await call(riann, 'GET', `/api/friends/${tim.id}`)).json<FriendProfile>();
    expect(profile.cosmetics.owned).toContain('nameEffect:creator');
    expect(profile.cosmetics.equipped).toMatchObject({ title: 'creator', nameEffect: 'creator', frame: 'diamond_core' });
    expect(profile.friend.equipped.title).toBe('creator');
  });
});
