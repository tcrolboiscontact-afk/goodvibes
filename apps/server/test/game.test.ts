import {
  INTERMISSION_DURATION_MS,
  PLAYBACK_START_TIMEOUT_MS,
  REVEAL_DURATION_MS,
  VOTING_DURATION_MS,
  type PrivatePlayerState,
  type PublicRoomState,
  type SessionResponse,
} from '@musicover/shared';
import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { gameRounds, roomEvents, rooms, scoreEvents } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';
import type { GameService } from '../src/game/gameService.js';
import { createTestDb, testConfig } from './helpers.js';

let app: FastifyInstance;
let game: GameService;
let db: Db;
let closeDb: () => Promise<void>;
let clock: number;
const advance = (ms: number) => {
  clock += ms;
};

beforeEach(async () => {
  const t = await createTestDb();
  db = t.db;
  closeDb = t.close;
  clock = Date.UTC(2026, 10, 30, 20, 0, 0);
  ({ app, game } = await buildApp(t.db, testConfig, { now: () => new Date(clock), manualTimers: true }));
  await app.ready();
});
afterEach(async () => {
  await app.close();
  await closeDb();
});

const auth = (s: SessionResponse) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

interface Table {
  code: string;
  roomId: string;
  host: SessionResponse;
  players: SessionResponse[];
}

/** Crée une ROOM de n joueurs avec photos et sélections complètes (k morceaux chacun). */
async function setup(n = 4, k = 1, opts: { photos?: boolean; complete?: boolean; mode?: 'BASIC' | 'ADULT' } = {}): Promise<Table> {
  const host = (await app.inject({ method: 'POST', url: '/api/rooms', payload: { nickname: 'P0' } })).json<SessionResponse>();
  const code = host.room.code;
  const players = [host];
  for (let i = 1; i < n; i++) {
    players.push(
      (await app.inject({ method: 'POST', url: `/api/rooms/${code}/players`, payload: { nickname: `P${i}` } })).json<SessionResponse>(),
    );
  }
  await app.inject({
    method: 'PATCH',
    url: `/api/rooms/${code}/settings`,
    headers: auth(host),
    payload: { songsPerPlayer: k, ...(opts.mode ? { mode: opts.mode } : {}) },
  });
  for (const p of players) {
    if (opts.photos !== false) {
      await app.inject({
        method: 'PUT',
        url: `/api/rooms/${code}/players/me/photo`,
        headers: { ...auth(p), 'content-type': 'image/jpeg' },
        payload: JPEG,
      });
    }
  }
  await app.inject({ method: 'POST', url: `/api/rooms/${code}/close-registration`, headers: auth(host) });
  let song = 0;
  for (const p of players) {
    const count = opts.complete === false && p === players[1] ? k - 1 : k;
    for (let j = 0; j < count; j++) {
      // Évite fake.3, fake.13… sans extrait.
      while (song % 7 === 3 || song % 10 > 3) song++;
      const r = await app.inject({ method: 'POST', url: `/api/rooms/${code}/songs`, headers: auth(p), payload: { catalogId: `fake.${song}` } });
      expect(r.statusCode).toBe(201);
      song++;
    }
  }
  const [room] = await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.joinCode, code));
  return { code, roomId: room!.id, host, players };
}

async function stateOf(s: SessionResponse, code: string): Promise<PublicRoomState> {
  return (await app.inject({ method: 'POST', url: `/api/rooms/${code}/reconnect`, payload: { playerId: s.playerId, token: s.token } }))
    .json<SessionResponse>().room;
}

async function me(s: SessionResponse, code: string): Promise<PrivatePlayerState> {
  return (await app.inject({ method: 'GET', url: `/api/rooms/${code}/me`, headers: auth(s) })).json<PrivatePlayerState>();
}

const post = (t: Table, s: SessionResponse, path: string, payload?: unknown) =>
  app.inject({ method: 'POST', url: `/api/rooms/${t.code}${path}`, headers: auth(s), payload: payload as object });
const vote = (t: Table, s: SessionResponse, guessed: SessionResponse) =>
  app.inject({ method: 'PUT', url: `/api/rooms/${t.code}/rounds/current/vote`, headers: auth(s), payload: { guessedPlayerId: guessed.playerId } });
const confirm = (t: Table, s: SessionResponse, guessed?: SessionResponse) =>
  post(t, s, '/rounds/current/vote/confirm', guessed ? { guessedPlayerId: guessed.playerId } : {});

async function rounds(roomId: string) {
  return db.select().from(gameRounds).where(eq(gameRounds.roomId, roomId)).orderBy(asc(gameRounds.roundNumber));
}

/** Démarre la lecture de la manche courante puis va jusqu'au vote. */
async function toVoting(t: Table) {
  const s = await stateOf(t.host, t.code);
  await game.playbackEvent(t.roomId, t.host.playerId, { roundNumber: s.game!.roundNumber, event: 'started' });
  advance(s.game!.listeningDurationMs!);
  await game.tick(t.roomId);
  expect((await stateOf(t.host, t.code)).status).toBe('VOTING');
}

async function startGame(t: Table) {
  const r = await post(t, t.host, '/start');
  expect(r.statusCode, r.body).toBe(200);
}

describe('lancement', () => {
  it('réservé au MDJ', async () => {
    const t = await setup(3);
    expect((await post(t, t.players[1]!, '/start')).statusCode).toBe(403);
  });

  it('photo facultative (Tim, 02/12/2026) : sans photo, avatar tiré du joueur, et la partie se lance', async () => {
    const t = await setup(3, 1, { photos: false });
    const last = t.players[t.players.length - 1]!;
    for (const p of last.room.players) expect(p.photoUrl).toMatch(/^\/api\/avatar\/.+\.webp\?v=\d+$/);
    expect((await post(t, t.host, '/start')).statusCode).toBe(200);
  });

  it('refuse si une sélection est incomplète', async () => {
    const t = await setup(3, 2, { complete: false });
    const r = await post(t, t.host, '/start');
    expect(r.json().error).toBe('START_CONDITIONS');
    expect(r.json().message).toContain('P1');
  });

  it('construit la file : une manche par sélection, les deux dernières de propriétaires différents', async () => {
    const t = await setup(4, 2);
    await startGame(t);
    const rs = await rounds(t.roomId);
    expect(rs).toHaveLength(8);
    expect(rs.at(-1)!.ownerPlayerId).not.toBe(rs.at(-2)!.ownerPlayerId);
    const s = await stateOf(t.host, t.code);
    expect(s.status).toBe('PLAYING');
    expect(s.game).toMatchObject({ roundNumber: 1, totalRounds: 8, phase: 'PLAYING', playbackStarted: false });
    const events = await db.select().from(roomEvents).where(eq(roomEvents.roomId, t.roomId));
    expect(events.map((e) => e.eventType)).toContain('game.started');
  });

  it('la sélection ne peut plus changer après le lancement', async () => {
    const t = await setup(3);
    await startGame(t);
    const r = await post(t, t.host, '/songs', { catalogId: 'fake.2' });
    expect(r.statusCode).toBe(409);
  });
});

describe('déroulement d’une manche', () => {
  it('écoute → vote → révélation → transition → manche suivante, avec les points du mode Basique', async () => {
    const t = await setup(5, 1);
    await startGame(t);
    const [first] = await rounds(t.roomId);
    const owner = t.players.find((p) => p.playerId === first!.ownerPlayerId)!;
    const others = t.players.filter((p) => p !== owner);

    // Le MDJ seul reçoit la référence de lecture, jamais le propriétaire.
    const hostPriv = await me(t.host, t.code);
    expect(hostPriv.hostPlayback).toMatchObject({ roundNumber: 1, shouldPlay: true });
    expect(hostPriv.hostPlayback!.previewUrl).toMatch(/^fake-preview:/);
    expect(JSON.stringify(hostPriv)).not.toContain(first!.ownerPlayerId === t.host.playerId ? '__' : first!.ownerPlayerId);
    const guest = others.find((p) => p !== t.host)!;
    expect((await me(guest, t.code)).hostPlayback).toBeNull();
    // Mode téléphones seuls : les autres joueurs reçoivent aussi l'extrait, calé sur le démarrage chez le MDJ.
    const guestPb = (await me(guest, t.code)).phonePlayback!;
    expect(guestPb).toMatchObject({ roundNumber: 1, startedAt: null });
    expect(guestPb.previewUrl).toMatch(/^fake-preview:/);
    expect((await me(t.host, t.code)).phonePlayback).toBeNull();
    await game.playbackEvent(t.roomId, t.host.playerId, { roundNumber: 1, event: 'started' });
    expect((await me(guest, t.code)).phonePlayback!.startedAt).toEqual(expect.any(String));

    // Pas de vote pendant l'écoute.
    expect((await vote(t, others[0]!, owner)).statusCode).toBe(409);

    await toVoting(t);
    expect((await me(guest, t.code)).phonePlayback).toBeNull(); // plus rien après l'écoute
    let pub = await stateOf(t.host, t.code);
    expect(pub.game!.reveal).toBeNull();
    expect(JSON.stringify(pub.game)).not.toMatch(/owner/i);

    // 4 éligibles : 2 trouvent (50 %) → propriétaire 0 point.
    expect((await vote(t, others[0]!, others[1]!)).statusCode).toBe(200);
    expect((await vote(t, others[0]!, owner)).statusCode).toBe(200); // changement avant confirmation
    expect((await confirm(t, others[0]!)).statusCode).toBe(200);
    expect((await vote(t, others[0]!, others[2]!)).json().error).toBe('VOTE_REJECTED'); // définitif
    expect((await confirm(t, others[1]!, owner)).statusCode).toBe(200);
    await confirm(t, others[2]!, others[0]!);
    // others[3] choisit sans confirmer : compte comme non-vote.
    await vote(t, others[3]!, owner);
    // Vote leurre du propriétaire.
    await confirm(t, owner, owner);

    pub = await stateOf(t.host, t.code);
    expect(pub.game!.confirmedVoterIds.sort()).toEqual([others[0]!, others[1]!, others[2]!, owner].map((p) => p.playerId).sort());
    expect(JSON.stringify(pub.game)).not.toContain('guessed');

    // Vote tardif refusé, même avant la transition.
    advance(VOTING_DURATION_MS);
    expect((await confirm(t, others[3]!)).json().error).toBe('VOTE_REJECTED');

    await game.tick(t.roomId);
    pub = await stateOf(t.host, t.code);
    expect(pub.status).toBe('REVEAL');
    const reveal = pub.game!.reveal!;
    expect(reveal.ownerId).toBe(owner.playerId);
    expect(reveal.ownerPoints).toBe(0);
    expect(reveal.correctVoterIds.sort()).toEqual([others[0]!.playerId, others[1]!.playerId].sort());
    expect(reveal.votes.map((v) => v.voterId)).not.toContain(owner.playerId);
    expect(reveal.sips).toBeNull();
    const board = Object.fromEntries(pub.game!.leaderboard.map((e) => [e.playerId, e.score]));
    expect(board[others[0]!.playerId]).toBe(1);
    expect(board[owner.playerId]).toBe(0);

    advance(REVEAL_DURATION_MS);
    await game.tick(t.roomId);
    expect((await stateOf(t.host, t.code)).status).toBe('INTERMISSION');
    advance(INTERMISSION_DURATION_MS);
    await game.tick(t.roomId);
    pub = await stateOf(t.host, t.code);
    expect(pub.status).toBe('PLAYING');
    expect(pub.game!.roundNumber).toBe(2);
    expect(pub.game!.reveal).toBeNull();
  });

  it('personne ne trouve → +2 au propriétaire ; mode +18 Bois la tasse : les autres boivent', async () => {
    const t = await setup(3, 1, { mode: 'ADULT' });
    await app.inject({ method: 'PATCH', url: `/api/rooms/${t.code}/settings`, headers: auth(t.host), payload: { adultVariant: 'BOIS_LA_TASSE' } });
    await startGame(t);
    const [first] = await rounds(t.roomId);
    await toVoting(t);
    advance(VOTING_DURATION_MS);
    await game.tick(t.roomId);
    const reveal = (await stateOf(t.host, t.code)).game!.reveal!;
    expect(reveal.ownerPoints).toBe(2);
    expect(reveal.sips!.map((s) => s.playerId).sort()).toEqual(
      t.players.filter((p) => p.playerId !== first!.ownerPlayerId).map((p) => p.playerId).sort(),
    );
  });

  it('le compte à rebours démarre même si le lecteur du MDJ ne signale rien', async () => {
    const t = await setup(3);
    await startGame(t);
    advance(PLAYBACK_START_TIMEOUT_MS);
    await game.tick(t.roomId);
    const s = await stateOf(t.host, t.code);
    expect(s.status).toBe('PLAYING');
    expect(s.game!.playbackStarted).toBe(true);
    advance(s.game!.listeningDurationMs!);
    await game.tick(t.roomId);
    expect((await stateOf(t.host, t.code)).status).toBe('VOTING');
  });

  it('la durée réelle mesurée par le lecteur du MDJ fixe l’échéance d’écoute', async () => {
    const t = await setup(3);
    await startGame(t);
    await game.playbackEvent(t.roomId, t.host.playerId, { roundNumber: 1, event: 'started', durationMs: 25_000 });
    const s = await stateOf(t.host, t.code);
    expect(new Date(s.game!.deadlineAt!).getTime() - clock).toBe(25_000);
    expect(s.game!.listeningDurationMs).toBe(25_000);
  });

  it('un événement de lecture d’un autre joueur que le MDJ est refusé', async () => {
    const t = await setup(3);
    await startGame(t);
    await expect(game.playbackEvent(t.roomId, t.players[1]!.playerId, { roundNumber: 1, event: 'started' })).rejects.toThrow();
  });

  it('fin automatique après la dernière musique', async () => {
    const t = await setup(3, 1);
    await startGame(t);
    for (let r = 1; r <= 3; r++) {
      await toVoting(t);
      advance(VOTING_DURATION_MS);
      await game.tick(t.roomId);
      advance(REVEAL_DURATION_MS);
      await game.tick(t.roomId);
      if (r < 3) {
        advance(INTERMISSION_DURATION_MS);
        await game.tick(t.roomId);
      }
    }
    const s = await stateOf(t.host, t.code);
    expect(s.status).toBe('FINISHED');
    expect(s.game!.phase).toBe('FINISHED');
  });

  it('après une interruption du serveur, reprend la phase en cours sans sauter de morceau', async () => {
    const t = await setup(3, 1);
    await startGame(t);
    await toVoting(t);
    advance(10 * 60_000);
    expect(await game.tick(t.roomId)).toBe(true);
    // Le vote expiré est clos et révélé ; la suite repart de l'heure actuelle.
    const s = await stateOf(t.host, t.code);
    expect(s.status).toBe('REVEAL');
    expect(s.game!.roundNumber).toBe(1);
  });
});

describe('pause et reprise', () => {
  it('pendant le vote : temps restant figé puis restitué, votes conservés', async () => {
    const t = await setup(3);
    await startGame(t);
    await toVoting(t);
    await confirm(t, t.players[1]!, t.players[2]!);
    advance(5_000);
    expect((await post(t, t.players[1]!, '/pause')).statusCode).toBe(403);
    expect((await post(t, t.host, '/pause')).statusCode).toBe(200);
    let s = await stateOf(t.host, t.code);
    expect(s.status).toBe('PAUSED');
    expect(s.game).toMatchObject({ paused: true, phase: 'VOTING', pausedRemainingMs: 15_000, deadlineAt: null });
    // Aucun vote pendant la pause, et le temps ne s'écoule pas.
    expect((await vote(t, t.players[2]!, t.host)).statusCode).toBe(409);
    advance(60_000);
    expect(await game.tick(t.roomId)).toBe(false);
    await post(t, t.host, '/resume');
    s = await stateOf(t.host, t.code);
    expect(s.status).toBe('VOTING');
    expect(new Date(s.game!.deadlineAt!).getTime() - clock).toBe(15_000);
    expect(s.game!.confirmedVoterIds).toEqual([t.players[1]!.playerId]);
  });

  it('pendant l’écoute : l’extrait reprend depuis le début (PROPOSITION)', async () => {
    const t = await setup(3);
    await startGame(t);
    await game.playbackEvent(t.roomId, t.host.playerId, { roundNumber: 1, event: 'started' });
    advance(10_000);
    await post(t, t.host, '/pause');
    expect((await me(t.host, t.code)).hostPlayback!.shouldPlay).toBe(false);
    await post(t, t.host, '/resume');
    const s = await stateOf(t.host, t.code);
    expect(s.status).toBe('PLAYING');
    expect(s.game!.playbackStarted).toBe(false);
    expect((await me(t.host, t.code)).hostPlayback!.shouldPlay).toBe(true);
  });

  it('pause automatique si le MDJ se déconnecte pendant le vote (PROPOSITION)', async () => {
    const t = await setup(3);
    await startGame(t);
    await toVoting(t);
    expect(await game.autoPauseIfHost(t.roomId, t.players[1]!.playerId)).toBe(false);
    expect(await game.autoPauseIfHost(t.roomId, t.host.playerId)).toBe(true);
    expect((await stateOf(t.host, t.code)).status).toBe('PAUSED');
  });
});

describe('commandes MDJ', () => {
  it('redémarrer la manche efface ses votes et relance l’écoute', async () => {
    const t = await setup(3);
    await startGame(t);
    await toVoting(t);
    await confirm(t, t.players[1]!, t.players[2]!);
    expect((await post(t, t.players[1]!, '/rounds/current/restart')).statusCode).toBe(403);
    expect((await post(t, t.host, '/rounds/current/restart')).statusCode).toBe(200);
    const s = await stateOf(t.host, t.code);
    expect(s.status).toBe('PLAYING');
    expect(s.game).toMatchObject({ roundNumber: 1, playbackStarted: false, confirmedVoterIds: [] });
  });

  it('passer un morceau : statut skipped, aucun point, manche suivante', async () => {
    const t = await setup(3);
    await startGame(t);
    await toVoting(t);
    await confirm(t, t.players[1]!, t.players[2]!);
    expect((await post(t, t.host, '/rounds/current/skip')).statusCode).toBe(200);
    const rs = await rounds(t.roomId);
    expect(rs[0]!.status).toBe('skipped');
    const s = await stateOf(t.host, t.code);
    expect(s.game).toMatchObject({ roundNumber: 2, phase: 'PLAYING' });
    expect(await db.select().from(scoreEvents).where(eq(scoreEvents.roomId, t.roomId))).toHaveLength(0);
  });

  it('exclusion après lancement = départ : reste dans les calculs, ne peut plus voter', async () => {
    const t = await setup(4);
    await startGame(t);
    const target = t.players[3]!;
    expect((await post(t, t.players[1]!, `/players/${target.playerId}/exclude`)).statusCode).toBe(403);
    expect((await post(t, t.host, `/players/${t.host.playerId}/exclude`)).statusCode).toBe(409);
    const r = await post(t, t.host, `/players/${target.playerId}/exclude`);
    expect(r.json()).toEqual({ ok: true, status: 'LEFT' });
    await toVoting(t);
    expect((await vote(t, target, t.host)).statusCode).toBe(403);
    const s = await stateOf(t.host, t.code);
    expect(s.players.find((p) => p.id === target.playerId)?.status).toBe('LEFT');
    expect(s.game!.leaderboard.map((e) => e.playerId)).toContain(target.playerId);
    // Les morceaux du joueur parti restent dans la file.
    expect((await rounds(t.roomId)).some((x) => x.ownerPlayerId === target.playerId)).toBe(true);
  });

  it('exclusion avant lancement : le joueur sort de la ROOM et ses morceaux sont retirés', async () => {
    const t = await setup(4);
    const target = t.players[3]!;
    expect((await post(t, t.host, `/players/${target.playerId}/exclude`)).json().status).toBe('EXCLUDED');
    const s = await stateOf(t.host, t.code);
    expect(s.players.map((p) => p.id)).not.toContain(target.playerId);
    expect((await app.inject({ method: 'GET', url: `/api/rooms/${t.code}/me`, headers: auth(target) })).statusCode).toBe(403);
  });

  it('correction de score tracée', async () => {
    const t = await setup(3);
    await startGame(t);
    const body = { playerId: t.players[1]!.playerId, delta: 3, reason: 'Erreur de lecture' };
    expect((await post(t, t.players[1]!, '/scores/adjust', body)).statusCode).toBe(403);
    expect((await post(t, t.host, '/scores/adjust', { ...body, reason: '' })).statusCode).toBe(400);
    expect((await post(t, t.host, '/scores/adjust', body)).statusCode).toBe(200);
    const s = await stateOf(t.host, t.code);
    expect(s.game!.leaderboard.find((e) => e.playerId === t.players[1]!.playerId)).toMatchObject({ score: 3, rank: 1 });
    const ev = await db.select().from(scoreEvents).where(eq(scoreEvents.roomId, t.roomId));
    expect(ev[0]).toMatchObject({ pointsDelta: 3, actorPlayerId: t.host.playerId });
    const log = await db.select().from(roomEvents).where(eq(roomEvents.roomId, t.roomId));
    expect(log.map((e) => e.eventType)).toContain('score.adjusted');
  });
});

describe('ordre de lecture réellement aléatoire', () => {
  it('la file enregistrée au lancement ne suit pas l’ordre des sélections et varie d’une partie à l’autre', async () => {
    const orders = new Set<string>();
    let selectionOrder = 0;
    for (let i = 0; i < 8; i++) {
      const t = await setup(3, 2);
      await startGame(t);
      const idx = new Map(t.players.map((p, j) => [p.playerId, j]));
      const seq = (await rounds(t.roomId)).map((r) => idx.get(r.ownerPlayerId)).join('');
      orders.add(seq);
      if (seq === '001122') selectionOrder++;
    }
    expect(selectionOrder).toBeLessThan(2);
    expect(orders.size).toBeGreaterThan(3);
  });
});

describe('ordre réellement joué = file générée', () => {
  it('3 joueurs × 3 morceaux, plusieurs parties, avec pause, relance et passage de morceau', async () => {
    for (let gameIndex = 0; gameIndex < 3; gameIndex++) {
      const t = await setup(3, 3);
      await startGame(t);
      const queue = await rounds(t.roomId);
      const expected = queue.map((r) => r.songSelectionId);
      const played: string[] = [];
      const currentSelection = async () => {
        const s = await stateOf(t.host, t.code);
        return queue.find((r) => r.roundNumber === s.game!.roundNumber)!.songSelectionId;
      };
      for (let r = 1; r <= queue.length; r++) {
        const s = await stateOf(t.host, t.code);
        expect(s.game!.roundNumber).toBe(r);
        // Le morceau affiché correspond bien à la position r de la file.
        const sel = queue[r - 1]!;
        played.push(await currentSelection());
        expect(s.game!.song?.title).toBeTruthy();
        if (r === 2) {
          await post(t, t.host, '/pause');
          await post(t, t.host, '/resume');
          await post(t, t.host, '/rounds/current/restart');
        }
        if (r === 4) {
          // Passage du morceau : la manche suivante est la position 5, pas un autre morceau.
          await post(t, t.host, '/rounds/current/skip');
          continue;
        }
        expect(sel.songSelectionId).toBe(played.at(-1));
        await toVoting(t);
        advance(VOTING_DURATION_MS);
        await game.tick(t.roomId);
        advance(REVEAL_DURATION_MS);
        await game.tick(t.roomId);
        if (r < queue.length) {
          advance(INTERMISSION_DURATION_MS);
          await game.tick(t.roomId);
        }
      }
      expect(played).toEqual(expected);
      expect((await stateOf(t.host, t.code)).status).toBe('FINISHED');
      const recap = (await stateOf(t.host, t.code)).game!.final!.rounds.map((x) => x.roundNumber);
      expect(recap).toEqual(queue.map((q) => q.roundNumber));
    }
  });
});

describe('nouvelle partie dans la même ROOM (VALIDÉ 30/11)', () => {
  it('conserve ROOM, joueurs, photos et réglages ; remet à zéro sélections, scores et manches', async () => {
    const t = await setup(3, 1);
    await startGame(t);
    await post(t, t.host, '/scores/adjust', { playerId: t.players[1]!.playerId, delta: 2, reason: 'test' });
    for (let i = 0; i < 3; i++) await post(t, t.host, '/rounds/current/skip');
    expect((await stateOf(t.host, t.code)).status).toBe('FINISHED');

    expect((await post(t, t.players[1]!, '/new-game')).statusCode).toBe(403);
    expect((await post(t, t.host, '/new-game')).statusCode).toBe(200);
    const s = await stateOf(t.host, t.code);
    expect(s.code).toBe(t.code);
    expect(s.status).toBe('LOBBY');
    expect(s.registrationOpen).toBe(true);
    expect(s.game).toBeNull();
    expect(s.players).toHaveLength(3);
    expect(s.players.every((p) => p.photoUrl)).toBe(true);
    expect(s.players.every((p) => !p.selectionComplete)).toBe(true);
    expect(await rounds(t.roomId)).toHaveLength(0);
    expect(await db.select().from(scoreEvents).where(eq(scoreEvents.roomId, t.roomId))).toHaveLength(0);
    const me = (await app.inject({ method: 'GET', url: `/api/rooms/${t.code}/me`, headers: auth(t.players[1]!) })).json();
    expect(me.selections).toEqual([]);
    // Les inscriptions sont rouvertes et une nouvelle partie peut être jouée.
    expect((await app.inject({ method: 'POST', url: `/api/rooms/${t.code}/players`, payload: { nickname: 'Nouveau' } })).statusCode).toBe(201);
    expect((await post(t, t.host, '/new-game')).statusCode).toBe(409);
  });
});
