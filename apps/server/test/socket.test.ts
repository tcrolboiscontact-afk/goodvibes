import type {
  AckResponse,
  ClientToServerEvents,
  PublicRoomState,
  ServerToClientEvents,
  SessionResponse,
} from '@musicover/shared';
import type { FastifyInstance } from 'fastify';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestDb, testConfig } from './helpers.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let app: FastifyInstance;
let closeDb: () => Promise<void>;
let baseUrl: string;
const clients: ClientSocket[] = [];

beforeEach(async () => {
  const t = await createTestDb();
  closeDb = t.close;
  ({ app } = await buildApp(t.db, testConfig));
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

function open(s: SessionResponse, token = s.token): ClientSocket {
  const c: ClientSocket = connect(baseUrl, {
    auth: { roomCode: s.room.code, playerId: s.playerId, token },
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  clients.push(c);
  return c;
}

/** Attend un état de ROOM qui satisfait le prédicat. */
function waitForState(c: ClientSocket, pred: (s: PublicRoomState) => boolean): Promise<PublicRoomState> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('état attendu non reçu')), 5000);
    const handler = (s: PublicRoomState) => {
      if (pred(s)) {
        clearTimeout(timer);
        c.off('room.state', handler);
        resolve(s);
      }
    };
    c.on('room.state', handler);
  });
}

const isConnected = (s: PublicRoomState, id: string) => s.players.find((p) => p.id === id)?.connected === true;

describe('lobby temps réel', () => {
  it('diffuse les arrivées et la présence', async () => {
    const host = await post<SessionResponse>('/api/rooms', { nickname: 'Tim' });
    const hostSocket = open(host);
    await waitForState(hostSocket, (s) => isConnected(s, host.playerId));

    // L'écoute commence avant l'inscription : la diffusion a lieu avant la réponse HTTP.
    const arrived = waitForState(hostSocket, (s) => s.players.some((p) => p.nickname === 'Léa'));
    const lea = await post<SessionResponse>(`/api/rooms/${host.room.code}/players`, { nickname: 'Léa' });
    await arrived;

    const leaSocket = open(lea);
    await waitForState(hostSocket, (s) => isConnected(s, lea.playerId));

    leaSocket.disconnect();
    const state = await waitForState(
      hostSocket,
      (s) => s.players.find((p) => p.id === lea.playerId)?.connected === false,
    );
    expect(JSON.stringify(state)).not.toMatch(/hash|token/i);
  });

  it('reste connecté tant qu’un autre onglet est ouvert', async () => {
    const host = await post<SessionResponse>('/api/rooms', { nickname: 'Tim' });
    const hostSocket = open(host);
    await waitForState(hostSocket, (s) => isConnected(s, host.playerId));
    const lea = await post<SessionResponse>(`/api/rooms/${host.room.code}/players`, { nickname: 'Léa' });
    const tab1 = open(lea);
    await waitForState(hostSocket, (s) => isConnected(s, lea.playerId));
    const tab2 = open(lea);
    await new Promise<void>((r) => tab2.on('connect', () => r()));
    await new Promise((r) => setTimeout(r, 200));
    const seen: PublicRoomState[] = [];
    hostSocket.on('room.state', (s) => seen.push(s));
    tab1.disconnect();
    await new Promise((r) => setTimeout(r, 400));
    // tab2 est toujours ouvert : aucun état ne doit montrer Léa déconnectée.
    expect(seen.every((s) => isConnected(s, lea.playerId))).toBe(true);
    tab2.disconnect();
    await waitForState(hostSocket, (s) => !isConnected(s, lea.playerId));
  });

  it('refuse une connexion avec un jeton invalide', async () => {
    const host = await post<SessionResponse>('/api/rooms', { nickname: 'Tim' });
    const c = open(host, 'x'.repeat(43));
    const err = await new Promise<Error>((r) => c.on('connect_error', r));
    expect(err.message).toBe('UNAUTHORIZED');
  });

  it('restaure l’identité après reconnexion', async () => {
    const host = await post<SessionResponse>('/api/rooms', { nickname: 'Tim' });
    const first = open(host);
    await waitForState(first, (s) => isConnected(s, host.playerId));
    first.disconnect();
    const restored = await post<SessionResponse>(`/api/rooms/${host.room.code}/reconnect`, {
      playerId: host.playerId,
      token: host.token,
    });
    expect(restored.playerId).toBe(host.playerId);
    const second = open(host);
    const state = await waitForState(second, (s) => isConnected(s, host.playerId));
    expect(state.players.find((p) => p.id === host.playerId)).toMatchObject({ nickname: 'Tim', isHost: true });
  });

  it('ferme les inscriptions via socket : MDJ seulement, 3 joueurs minimum', async () => {
    const host = await post<SessionResponse>('/api/rooms', { nickname: 'Tim' });
    const a = await post<SessionResponse>(`/api/rooms/${host.room.code}/players`, { nickname: 'A' });
    const hostSocket = open(host);
    const aSocket = open(a);
    await waitForState(hostSocket, (s) => isConnected(s, a.playerId) && isConnected(s, host.playerId));

    const emit = (c: ClientSocket) => new Promise<AckResponse>((r) => c.emit('room.close_registration', r));
    expect(await emit(hostSocket)).toMatchObject({ ok: false, error: 'NOT_ENOUGH_PLAYERS' });

    await post<SessionResponse>(`/api/rooms/${host.room.code}/players`, { nickname: 'B' });
    expect(await emit(aSocket)).toMatchObject({ ok: false, error: 'FORBIDDEN' });

    const closed = waitForState(aSocket, (s) => s.status === 'SELECTION');
    expect(await emit(hostSocket)).toEqual({ ok: true });
    expect((await closed).registrationOpen).toBe(false);
  });
});
