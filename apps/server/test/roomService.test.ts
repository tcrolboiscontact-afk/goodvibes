import { isValidRoomCode } from '@musicover/shared';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { players, roomEvents, rooms } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import { DomainError } from '../src/errors.js';
import { createRoomService, type RoomService } from '../src/rooms/roomService.js';
import { hashToken } from '../src/security/tokens.js';
import { createTestDb } from './helpers.js';

let db: Db;
let close: () => Promise<void>;
let service: RoomService;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  service = createRoomService(db, { maxPlayersPerRoom: 50 });
});
afterEach(async () => close());

async function expectDomainError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof DomainError && e.code === code);
}

describe('création de ROOM', () => {
  it('crée une ROOM en LOBBY avec un code valide et un MDJ', async () => {
    const s = await service.createRoom('Tim');
    expect(isValidRoomCode(s.room.joinCode)).toBe(true);
    expect(s.room.status).toBe('LOBBY');
    expect(s.room.hostPlayerId).toBe(s.player.id);
    expect(s.player.isHost).toBe(true);
  });

  it('stocke uniquement le hash du jeton', async () => {
    const s = await service.createRoom('Tim');
    expect(s.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [row] = await db.select().from(players).where(eq(players.id, s.player.id));
    expect(row?.reconnectTokenHash).toBe(hashToken(s.token));
    expect(row?.reconnectTokenHash).not.toContain(s.token);
  });

  it('réessaie en cas de collision avec une ROOM active', async () => {
    const codes = ['AAAAAA', 'AAAAAA', 'BBBBBB'];
    const svc = createRoomService(db, { maxPlayersPerRoom: 50, generateCode: () => codes.shift() ?? 'CCCCCC' });
    const a = await svc.createRoom('A');
    const b = await svc.createRoom('B');
    expect(a.room.joinCode).toBe('AAAAAA');
    expect(b.room.joinCode).toBe('BBBBBB');
  });

  it('autorise la réutilisation d’un code après fermeture', async () => {
    const svc = createRoomService(db, { maxPlayersPerRoom: 50, generateCode: () => 'AAAAAA' });
    const a = await svc.createRoom('A');
    await db.update(rooms).set({ status: 'CLOSED' }).where(eq(rooms.id, a.room.id));
    const b = await svc.createRoom('B');
    expect(b.room.joinCode).toBe('AAAAAA');
    expect(b.room.id).not.toBe(a.room.id);
  });

  it('journalise la création', async () => {
    const s = await service.createRoom('Tim');
    const events = await db.select().from(roomEvents).where(eq(roomEvents.roomId, s.room.id));
    expect(events.map((e) => e.eventType)).toEqual(['room.created']);
  });
});

describe('inscription', () => {
  it('ajoute un joueur non MDJ', async () => {
    const host = await service.createRoom('Tim');
    const s = await service.joinRoom(host.room.joinCode, 'Léa');
    expect(s.player.isHost).toBe(false);
    const state = await service.getRoomState(host.room.id);
    expect(state.players.map((p) => p.nickname)).toEqual(['Tim', 'Léa']);
  });

  it('refuse un code inconnu', async () => {
    await expectDomainError(service.joinRoom('ZZZZZZ', 'Léa'), 'ROOM_NOT_FOUND');
  });

  it('refuse un pseudo déjà pris (insensible à la casse)', async () => {
    const host = await service.createRoom('Tim');
    await expectDomainError(service.joinRoom(host.room.joinCode, 'TIM'), 'NICKNAME_TAKEN');
  });

  it('respecte la limite technique de joueurs', async () => {
    const svc = createRoomService(db, { maxPlayersPerRoom: 3 });
    const host = await svc.createRoom('A');
    await svc.joinRoom(host.room.joinCode, 'B');
    await svc.joinRoom(host.room.joinCode, 'C');
    await expectDomainError(svc.joinRoom(host.room.joinCode, 'D'), 'ROOM_FULL');
  });

  it('sérialise les inscriptions concurrentes', async () => {
    const svc = createRoomService(db, { maxPlayersPerRoom: 4 });
    const host = await svc.createRoom('A');
    const results = await Promise.allSettled(
      ['B', 'C', 'D', 'E', 'F'].map((n) => svc.joinRoom(host.room.joinCode, n)),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect((await svc.getRoomState(host.room.id)).players).toHaveLength(4);
  });
});

describe('authentification et reconnexion', () => {
  it('restaure l’identité avec le bon jeton', async () => {
    const host = await service.createRoom('Tim');
    const s = await service.joinRoom(host.room.joinCode, 'Léa');
    const auth = await service.authenticate(host.room.joinCode, s.player.id, s.token);
    expect(auth.player.id).toBe(s.player.id);
    expect(auth.player.nickname).toBe('Léa');
  });

  it('refuse un mauvais jeton', async () => {
    const host = await service.createRoom('Tim');
    const s = await service.joinRoom(host.room.joinCode, 'Léa');
    await expectDomainError(service.authenticate(host.room.joinCode, s.player.id, host.token), 'UNAUTHORIZED');
  });

  it('refuse un joueur d’une autre ROOM', async () => {
    const a = await service.createRoom('Tim');
    const b = await service.createRoom('Max');
    await expectDomainError(service.authenticate(b.room.joinCode, a.player.id, a.token), 'UNAUTHORIZED');
  });

  it('refuse une ROOM fermée', async () => {
    const a = await service.createRoom('Tim');
    await db.update(rooms).set({ status: 'CLOSED' }).where(eq(rooms.id, a.room.id));
    await expectDomainError(service.authenticate(a.room.joinCode, a.player.id, a.token), 'UNAUTHORIZED');
  });

  it('refuse un joueur exclu', async () => {
    const a = await service.createRoom('Tim');
    const s = await service.joinRoom(a.room.joinCode, 'Léa');
    await db.update(players).set({ status: 'EXCLUDED' }).where(eq(players.id, s.player.id));
    await expectDomainError(service.authenticate(a.room.joinCode, s.player.id, s.token), 'FORBIDDEN');
  });
});

describe('présence', () => {
  it('passe connecté puis déconnecté et incrémente la version', async () => {
    const a = await service.createRoom('Tim');
    const v0 = (await service.getRoomState(a.room.id)).version;
    expect(await service.setPresence(a.player.id, true)).toBe(true);
    expect(await service.setPresence(a.player.id, true)).toBe(false);
    let state = await service.getRoomState(a.room.id);
    expect(state.players[0]?.connected).toBe(true);
    expect(state.version).toBe(v0 + 1);
    await service.setPresence(a.player.id, false);
    state = await service.getRoomState(a.room.id);
    expect(state.players[0]?.connected).toBe(false);
  });

  it('ne modifie pas un joueur exclu', async () => {
    const a = await service.createRoom('Tim');
    const s = await service.joinRoom(a.room.joinCode, 'Léa');
    await db.update(players).set({ status: 'EXCLUDED' }).where(eq(players.id, s.player.id));
    expect(await service.setPresence(s.player.id, true)).toBe(false);
  });
});

describe('fermeture des inscriptions', () => {
  async function roomWith(n: number) {
    const host = await service.createRoom('P0');
    const others = [];
    for (let i = 1; i < n; i++) others.push(await service.joinRoom(host.room.joinCode, `P${i}`));
    return { host, others };
  }

  it('refuse en dessous de 3 joueurs', async () => {
    const { host } = await roomWith(2);
    await expectDomainError(service.closeRegistration(host.room.id, host.player.id), 'NOT_ENOUGH_PLAYERS');
  });

  it('ne compte pas les joueurs exclus', async () => {
    const { host, others } = await roomWith(3);
    await db.update(players).set({ status: 'EXCLUDED' }).where(eq(players.id, others[0]!.player.id));
    await expectDomainError(service.closeRegistration(host.room.id, host.player.id), 'NOT_ENOUGH_PLAYERS');
  });

  it('refuse un joueur qui n’est pas MDJ', async () => {
    const { host, others } = await roomWith(3);
    await expectDomainError(service.closeRegistration(host.room.id, others[0]!.player.id), 'FORBIDDEN');
  });

  it('ferme à 3 joueurs, journalise et bloque les nouvelles inscriptions', async () => {
    const { host } = await roomWith(3);
    await service.closeRegistration(host.room.id, host.player.id);
    const state = await service.getRoomState(host.room.id);
    expect(state.status).toBe('SELECTION');
    expect(state.registrationOpen).toBe(false);
    const events = await db.select().from(roomEvents).where(eq(roomEvents.roomId, host.room.id));
    expect(events.map((e) => e.eventType)).toContain('room.registration_closed');
    await expectDomainError(service.joinRoom(host.room.joinCode, 'Tard'), 'REGISTRATION_CLOSED');
    await expectDomainError(service.closeRegistration(host.room.id, host.player.id), 'INVALID_STATE');
  });
});
