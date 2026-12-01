import { randomInt } from 'node:crypto';
import {
  FALLBACK_PREVIEW_DURATION_MS,
  INTERMISSION_DURATION_MS,
  MIN_PLAYERS,
  PLAYBACK_START_TIMEOUT_MS,
  REVEAL_DURATION_MS,
  RESUME_AUDIO_FROM_START,
  AUTO_PAUSE_ON_HOST_DISCONNECT,
  VOTING_DURATION_MS,
  VOTE_ALL_CONFIRMED_GRACE_MS,
  buildQueue,
  canBuildValidQueue,
  computeRound,
  computeFinalStats,
  computeSips,
  hostIsPlayer,
  parseStoredSettings,
  rankPlayers,
  type CurrentVote,
  type GamePhase,
  type HostPlayback,
  type PhonePlayback,
  type FinalSummary,
  type LeaderboardEntry,
  type RoundRecap,
  type StatsRound,
  type PlaybackEvent,
  type PublicGameState,
  type RandomInt,
  type RevealData,
  type RoomStatus,
} from '@musicover/shared';
import { and, asc, eq, gt, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { createHistoryService } from '../accounts/historyService.js';
import type { AppleMusicCatalog } from '../apple-music/catalog.js';
import {
  gameRounds,
  players,
  roomEvents,
  rooms,
  scoreEvents,
  songSelections,
  votes,
  type GameRoundRow,
  type PlayerRow,
  type RoomRow,
} from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface GameServiceOptions {
  catalog: AppleMusicCatalog;
  now?: () => Date;
  randomInt?: RandomInt;
}

/** Phases chronométrées de la partie (hors pause). */
const TIMED_PHASES: readonly RoomStatus[] = ['PLAYING', 'VOTING', 'REVEAL', 'INTERMISSION'];
const IN_GAME: readonly RoomStatus[] = [...TIMED_PHASES, 'PAUSED'];

/**
 * Participants : joueurs présents au lancement (les exclus avant lancement n'en font pas partie).
 * En double affichage, le MDJ (écran principal) ne joue pas.
 */
const isParticipantIn = (room: RoomRow) => {
  const hostPlays = hostIsPlayer(parseStoredSettings(room.settings));
  return (p: PlayerRow) => p.status !== 'EXCLUDED' && (hostPlays || !p.isHost);
};
/** Un joueur parti (ou exclu après lancement) reste dans les calculs mais ne peut plus agir. */
const canInteract = (p: PlayerRow) => p.status === 'CONNECTED' || p.status === 'DISCONNECTED';

/**
 * Moteur de jeu autoritaire. Toutes les transitions se font en transaction, ROOM verrouillée,
 * et sont idempotentes : `tick` peut être appelé à tout moment, il n'avance que si l'échéance est passée.
 */
export function createGameService(db: Db, opts: GameServiceOptions) {
  const now = opts.now ?? (() => new Date());
  const rand = opts.randomInt ?? randomInt;
  const { catalog } = opts;
  const history = createHistoryService();

  async function lockRoom(tx: Tx, roomId: string): Promise<RoomRow> {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
    return room;
  }

  function assertHost(room: RoomRow, actorId: string): void {
    if (room.hostPlayerId !== actorId) throw new DomainError('FORBIDDEN', 'Réservé au MDJ.');
  }

  async function logEvent(tx: Tx, roomId: string, actorPlayerId: string | null, eventType: string, payload = {}) {
    await tx.insert(roomEvents).values({ roomId, actorPlayerId, eventType, payload });
  }

  async function currentRound(tx: Tx | Db, room: RoomRow): Promise<GameRoundRow | undefined> {
    const [round] = await tx
      .select()
      .from(gameRounds)
      .where(and(eq(gameRounds.roomId, room.id), eq(gameRounds.roundNumber, room.currentRoundNumber)))
      .limit(1);
    return round;
  }

  async function setRoom(tx: Tx, roomId: string, patch: Partial<typeof rooms.$inferInsert>) {
    await tx
      .update(rooms)
      .set({ ...patch, version: sql`${rooms.version} + 1`, lastActivityAt: now() })
      .where(eq(rooms.id, roomId));
  }

  const plus = (ms: number) => new Date(now().getTime() + ms);

  /** Démarre la manche n : attente du début de lecture chez le MDJ. */
  async function startRound(tx: Tx, roomId: string, roundNumber: number) {
    await tx
      .update(gameRounds)
      .set({ status: 'playing', playbackStartedAt: null, listeningStartedAt: null })
      .where(and(eq(gameRounds.roomId, roomId), eq(gameRounds.roundNumber, roundNumber)));
    await setRoom(tx, roomId, {
      status: 'PLAYING',
      currentRoundNumber: roundNumber,
      phaseDeadlineAt: plus(PLAYBACK_START_TIMEOUT_MS),
      pausedPhase: null,
      pausedRemainingMs: null,
    });
  }

  async function listeningDuration(round: GameRoundRow, tx: Tx | Db): Promise<number> {
    const [sel] = await tx
      .select({ d: songSelections.previewDurationMs })
      .from(songSelections)
      .where(eq(songSelections.id, round.songSelectionId));
    return sel?.d ?? FALLBACK_PREVIEW_DURATION_MS;
  }

  /** Début effectif de l'écoute : le compte à rebours suit la durée réelle de l'extrait. */
  async function beginListening(tx: Tx, room: RoomRow, round: GameRoundRow) {
    const t = now();
    await tx
      .update(gameRounds)
      .set({ playbackStartedAt: t, listeningStartedAt: t })
      .where(eq(gameRounds.id, round.id));
    await setRoom(tx, room.id, { phaseDeadlineAt: plus(await listeningDuration(round, tx)) });
  }

  /** Passe à la manche suivante non jouée, ou termine la partie. */
  async function advanceToNext(tx: Tx, room: RoomRow) {
    const [next] = await tx
      .select({ n: gameRounds.roundNumber })
      .from(gameRounds)
      .where(
        and(
          eq(gameRounds.roomId, room.id),
          gt(gameRounds.roundNumber, room.currentRoundNumber),
          eq(gameRounds.status, 'pending'),
        ),
      )
      .orderBy(asc(gameRounds.roundNumber))
      .limit(1);
    if (next) await startRound(tx, room.id, next.n);
    else await finish(tx, room.id);
  }

  async function finish(tx: Tx, roomId: string) {
    await setRoom(tx, roomId, {
      status: 'FINISHED',
      finishedAt: now(),
      phaseDeadlineAt: null,
      pausedPhase: null,
      pausedRemainingMs: null,
    });
    // Historique des comptes connectés (les invités n'en ont pas).
    await history.recordFinishedGame(tx, roomId);
  }

  async function hasPendingAfter(tx: Tx, room: RoomRow): Promise<boolean> {
    const [row] = await tx
      .select({ id: gameRounds.id })
      .from(gameRounds)
      .where(
        and(
          eq(gameRounds.roomId, room.id),
          gt(gameRounds.roundNumber, room.currentRoundNumber),
          eq(gameRounds.status, 'pending'),
        ),
      )
      .limit(1);
    return !!row;
  }

  /** Fin du vote : calcul des points à partir des seuls votes confirmés. */
  async function reveal(tx: Tx, room: RoomRow, round: GameRoundRow) {
    const list = await tx.select().from(players).where(eq(players.roomId, room.id));
    const participantIds = list.filter(isParticipantIn(room)).map((p) => p.id);
    const roundVotes = await tx
      .select()
      .from(votes)
      .where(and(eq(votes.roundId, round.id), isNotNull(votes.confirmedAt)));
    const outcome = computeRound({
      ownerId: round.ownerPlayerId,
      participantIds,
      confirmedVotes: new Map(roundVotes.map((v) => [v.voterPlayerId, v.guessedPlayerId])),
    });
    for (const [playerId, delta] of Object.entries(outcome.pointsDelta)) {
      await tx.insert(scoreEvents).values({
        roomId: room.id,
        roundId: round.id,
        playerId,
        pointsDelta: delta,
        reason: playerId === round.ownerPlayerId ? 'owner_bonus' : 'correct_guess',
      });
      await tx
        .update(players)
        .set({ scoreTotal: sql`${players.scoreTotal} + ${delta}` })
        .where(eq(players.id, playerId));
    }
    await tx.update(gameRounds).set({ status: 'revealed', revealedAt: now() }).where(eq(gameRounds.id, round.id));
    await tx.update(songSelections).set({ status: 'played' }).where(eq(songSelections.id, round.songSelectionId));
    await setRoom(tx, room.id, { status: 'REVEAL', phaseDeadlineAt: plus(REVEAL_DURATION_MS) });
  }

  /**
   * Avance la partie si l'échéance de la phase est passée. Renvoie true si l'état a changé.
   * Plusieurs transitions peuvent s'enchaîner (ex. reprise après un long arrêt du serveur).
   */
  async function tick(roomId: string): Promise<boolean> {
    let changed = false;
    for (let guard = 0; guard < 10; guard++) {
      const stepped = await db.transaction(async (tx) => {
        const room = await lockRoom(tx, roomId);
        if (!TIMED_PHASES.includes(room.status) || !room.phaseDeadlineAt) return false;
        if (room.phaseDeadlineAt.getTime() > now().getTime()) return false;
        const round = await currentRound(tx, room);
        if (!round) {
          await finish(tx, roomId);
          return true;
        }
        switch (room.status) {
          case 'PLAYING':
            if (!round.playbackStartedAt) {
              // Le lecteur du MDJ n'a rien signalé : on démarre le compte à rebours quand même.
              await beginListening(tx, room, round);
            } else {
              await tx
                .update(gameRounds)
                .set({ status: 'voting', votingStartedAt: now(), votingDeadlineAt: plus(VOTING_DURATION_MS) })
                .where(eq(gameRounds.id, round.id));
              await setRoom(tx, roomId, { status: 'VOTING', phaseDeadlineAt: plus(VOTING_DURATION_MS) });
            }
            return true;
          case 'VOTING':
            await reveal(tx, room, round);
            return true;
          case 'REVEAL':
            if (await hasPendingAfter(tx, room)) {
              await setRoom(tx, roomId, { status: 'INTERMISSION', phaseDeadlineAt: plus(INTERMISSION_DURATION_MS) });
            } else {
              await finish(tx, roomId);
            }
            return true;
          case 'INTERMISSION':
            await advanceToNext(tx, room);
            return true;
          default:
            return false;
        }
      });
      if (!stepped) break;
      changed = true;
    }
    return changed;
  }

  /** Commande MDJ : lancement de la partie si toutes les préconditions sont réunies. */
  async function start(roomId: string, actorId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      if (room.status !== 'SELECTION') {
        throw new DomainError('INVALID_STATE', 'La partie ne peut être lancée que pendant la sélection.');
      }
      const list = (await tx.select().from(players).where(eq(players.roomId, roomId))).filter(isParticipantIn(room));
      if (list.length < MIN_PLAYERS) {
        throw new DomainError('NOT_ENOUGH_PLAYERS', `Il faut au moins ${MIN_PLAYERS} joueurs.`);
      }
      const selections = await tx.select().from(songSelections).where(eq(songSelections.roomId, roomId));
      const problems: string[] = [];
      for (const p of list) {
        const count = selections.filter((s) => s.ownerPlayerId === p.id).length;
        if (!p.photoAssetId) problems.push(`${p.nickname} n’a pas de photo`);
        if (count !== p.requiredSongCount) problems.push(`${p.nickname} n’a pas terminé sa sélection`);
      }
      // Chaque sélection doit toujours avoir un extrait disponible.
      for (const s of selections) {
        const song = await catalog.getSong(s.appleCatalogSongId);
        if (!song?.previewUrl) {
          const owner = list.find((p) => p.id === s.ownerPlayerId);
          problems.push(`un morceau de ${owner?.nickname ?? 'un joueur'} n’est plus disponible`);
          await tx.update(songSelections).set({ status: 'unavailable' }).where(eq(songSelections.id, s.id));
        }
      }
      if (problems.length) throw new DomainError('START_CONDITIONS', `Impossible de lancer : ${problems.join(', ')}.`);

      const items = selections.map((s) => ({ id: s.id, ownerId: s.ownerPlayerId }));
      if (!canBuildValidQueue(items)) {
        throw new DomainError('START_CONDITIONS', 'Impossible de construire la file de lecture.');
      }
      const queue = buildQueue(items, rand);
      await tx.insert(gameRounds).values(
        queue.map((item, i) => ({
          roomId,
          roundNumber: i + 1,
          songSelectionId: item.id,
          ownerPlayerId: item.ownerId,
        })),
      );
      await tx.update(songSelections).set({ status: 'queued' }).where(eq(songSelections.roomId, roomId));
      await setRoom(tx, roomId, { startedAt: now() });
      await startRound(tx, roomId, 1);
      await logEvent(tx, roomId, actorId, 'game.started', { rounds: queue.length, players: list.length });
    });
  }

  /** Événement du lecteur MDJ. Il ne peut que déclencher le compte à rebours, jamais un résultat. */
  async function playbackEvent(roomId: string, actorId: string, ev: PlaybackEvent): Promise<boolean> {
    return db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      if (room.status !== 'PLAYING' || room.currentRoundNumber !== ev.roundNumber) return false;
      const round = await currentRound(tx, room);
      if (!round) return false;
      if (ev.event === 'started' && !round.playbackStartedAt) {
        // La durée mesurée par le lecteur (bornée par le schéma) remplace la durée inconnue ou estimée.
        if (ev.durationMs) {
          await tx
            .update(songSelections)
            .set({ previewDurationMs: ev.durationMs })
            .where(eq(songSelections.id, round.songSelectionId));
        }
        await beginListening(tx, room, round);
        return true;
      }
      if (ev.event === 'error') {
        await logEvent(tx, roomId, actorId, 'game.playback_error', { roundNumber: ev.roundNumber });
      }
      return false;
    });
  }

  async function participantOrThrow(tx: Tx, roomId: string, playerId: string): Promise<PlayerRow> {
    const [p] = await tx
      .select()
      .from(players)
      .where(and(eq(players.id, playerId), eq(players.roomId, roomId)))
      .limit(1);
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!p || !room || !isParticipantIn(room)(p)) throw new DomainError('VOTE_REJECTED', 'Ce joueur ne participe pas.');
    return p;
  }

  async function lockVoting(tx: Tx, roomId: string, voterId: string) {
    const room = await lockRoom(tx, roomId);
    if (room.status !== 'VOTING' || !room.phaseDeadlineAt) {
      throw new DomainError('VOTE_REJECTED', 'Le vote n’est pas ouvert.');
    }
    // Échéance serveur : aucun vote après la fin du délai, même si la transition n'a pas encore eu lieu.
    if (now().getTime() >= room.phaseDeadlineAt.getTime()) {
      throw new DomainError('VOTE_REJECTED', 'Le temps de vote est écoulé.');
    }
    const voter = await participantOrThrow(tx, roomId, voterId);
    if (!canInteract(voter)) throw new DomainError('FORBIDDEN', 'Tu ne peux plus voter.');
    const round = await currentRound(tx, room);
    if (!round) throw new DomainError('VOTE_REJECTED', 'Manche introuvable.');
    const [existing] = await tx
      .select()
      .from(votes)
      .where(and(eq(votes.roundId, round.id), eq(votes.voterPlayerId, voterId)))
      .limit(1);
    return { room, round, existing };
  }

  /** Enregistre ou modifie le choix (avant confirmation uniquement). */
  async function castVote(roomId: string, voterId: string, guessedId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const { round, existing } = await lockVoting(tx, roomId, voterId);
      if (existing?.confirmedAt) throw new DomainError('VOTE_REJECTED', 'Ton vote est déjà confirmé.');
      await participantOrThrow(tx, roomId, guessedId);
      const isOwnerDecoy = voterId === round.ownerPlayerId;
      if (existing) {
        await tx
          .update(votes)
          .set({ guessedPlayerId: guessedId, updatedAt: now(), isOwnerDecoy })
          .where(eq(votes.id, existing.id));
      } else {
        await tx.insert(votes).values({ roundId: round.id, voterPlayerId: voterId, guessedPlayerId: guessedId, isOwnerDecoy });
      }
    });
  }

  /**
   * Vote écourté (VALIDÉ 30/11) : votants attendus = joueurs de la partie connectés (non exclus,
   * non partis), propriétaire compris. Quand tous ont confirmé, l'échéance passe à maintenant + 2 s,
   * jamais plus tard que l'échéance en cours. Rien pendant une pause. Renvoie true si avancée.
   */
  async function shortenVotingIfComplete(tx: Tx, room: RoomRow): Promise<boolean> {
    if (room.status !== 'VOTING' || !room.phaseDeadlineAt) return false;
    const round = await currentRound(tx, room);
    if (!round) return false;
    const list = await tx.select().from(players).where(eq(players.roomId, room.id));
    const expected = list.filter(isParticipantIn(room)).filter((p) => p.status === 'CONNECTED');
    if (expected.length === 0) return false;
    const confirmed = new Set(
      (
        await tx
          .select({ id: votes.voterPlayerId })
          .from(votes)
          .where(and(eq(votes.roundId, round.id), isNotNull(votes.confirmedAt)))
      ).map((v) => v.id),
    );
    if (!expected.every((p) => confirmed.has(p.id))) return false;
    const target = Math.min(room.phaseDeadlineAt.getTime(), now().getTime() + VOTE_ALL_CONFIRMED_GRACE_MS);
    if (target >= room.phaseDeadlineAt.getTime()) return false;
    await tx.update(gameRounds).set({ votingDeadlineAt: new Date(target) }).where(eq(gameRounds.id, round.id));
    await setRoom(tx, room.id, { phaseDeadlineAt: new Date(target) });
    return true;
  }

  /** Réévalue le vote écourté (déconnexion, exclusion, reprise). */
  async function checkVotingComplete(roomId: string): Promise<boolean> {
    return db.transaction(async (tx) => shortenVotingIfComplete(tx, await lockRoom(tx, roomId)));
  }

  /** Confirme le vote : il devient définitif. */
  async function confirmVote(roomId: string, voterId: string, guessedId?: string): Promise<void> {
    await db.transaction(async (tx) => {
      const { round, existing } = await lockVoting(tx, roomId, voterId);
      if (existing?.confirmedAt) throw new DomainError('VOTE_REJECTED', 'Ton vote est déjà confirmé.');
      const target = guessedId ?? existing?.guessedPlayerId;
      if (!target) throw new DomainError('VOTE_REJECTED', 'Choisis d’abord un joueur.');
      await participantOrThrow(tx, roomId, target);
      const isOwnerDecoy = voterId === round.ownerPlayerId;
      if (existing) {
        await tx
          .update(votes)
          .set({ guessedPlayerId: target, confirmedAt: now(), updatedAt: now(), isOwnerDecoy })
          .where(eq(votes.id, existing.id));
      } else {
        await tx.insert(votes).values({
          roundId: round.id,
          voterPlayerId: voterId,
          guessedPlayerId: target,
          confirmedAt: now(),
          isOwnerDecoy,
        });
      }
      await setRoom(tx, roomId, {});
      await shortenVotingIfComplete(tx, await lockRoom(tx, roomId));
    });
  }

  /** Pause à tout moment de la partie : lecture et compteurs arrêtés, état conservé. */
  async function pause(roomId: string, actorId: string | null, reason: 'host' | 'host_disconnected' = 'host') {
    await db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      if (actorId) assertHost(room, actorId);
      if (!TIMED_PHASES.includes(room.status)) {
        if (actorId) throw new DomainError('INVALID_STATE', 'Rien à mettre en pause.');
        return;
      }
      const remaining = room.phaseDeadlineAt ? Math.max(0, room.phaseDeadlineAt.getTime() - now().getTime()) : null;
      await setRoom(tx, roomId, {
        status: 'PAUSED',
        pausedPhase: room.status,
        pausedRemainingMs: remaining,
        phaseDeadlineAt: null,
      });
      await logEvent(tx, roomId, actorId, 'game.paused', { phase: room.status, reason });
    });
  }

  /** Reprise exactement dans l'état sauvegardé (l'extrait reprend depuis le début : PROPOSITION). */
  async function resume(roomId: string, actorId: string) {
    await db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      if (room.status !== 'PAUSED' || !room.pausedPhase) throw new DomainError('INVALID_STATE', 'La partie n’est pas en pause.');
      if (room.pausedPhase === 'PLAYING' && RESUME_AUDIO_FROM_START) {
        await startRound(tx, roomId, room.currentRoundNumber);
      } else {
        await setRoom(tx, roomId, {
          status: room.pausedPhase,
          phaseDeadlineAt: plus(room.pausedRemainingMs ?? 0),
          pausedPhase: null,
          pausedRemainingMs: null,
        });
      }
      await logEvent(tx, roomId, actorId, 'game.resumed', { phase: room.pausedPhase });
      // À la reprise, la règle du vote écourté est réévaluée.
      await shortenVotingIfComplete(tx, await lockRoom(tx, roomId));
    });
  }

  /** PROPOSITION : pause automatique si le MDJ se déconnecte pendant l'écoute ou le vote. */
  async function autoPauseIfHost(roomId: string, playerId: string): Promise<boolean> {
    if (!AUTO_PAUSE_ON_HOST_DISCONNECT) return false;
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!room || room.hostPlayerId !== playerId) return false;
    if (room.status !== 'PLAYING' && room.status !== 'VOTING') return false;
    await pause(roomId, null, 'host_disconnected');
    return true;
  }

  /** Phase effective (en tenant compte de la pause). */
  const effectivePhase = (room: RoomRow) => (room.status === 'PAUSED' ? room.pausedPhase : room.status);

  /** Commande MDJ : relance la manche en cours (problème technique). Les votes de la manche sont effacés. */
  async function restartRound(roomId: string, actorId: string) {
    await db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      const phase = effectivePhase(room);
      if (phase !== 'PLAYING' && phase !== 'VOTING') {
        throw new DomainError('INVALID_STATE', 'Seule une manche en écoute ou en vote peut être relancée.');
      }
      const round = await currentRound(tx, room);
      if (!round) throw new DomainError('INVALID_STATE', 'Manche introuvable.');
      await tx.delete(votes).where(eq(votes.roundId, round.id));
      await tx
        .update(gameRounds)
        .set({ votingStartedAt: null, votingDeadlineAt: null })
        .where(eq(gameRounds.id, round.id));
      await startRound(tx, roomId, room.currentRoundNumber);
      await logEvent(tx, roomId, actorId, 'game.round_restarted', { roundNumber: room.currentRoundNumber });
    });
  }

  /** Commande MDJ : passe le morceau (indisponible). Aucun point, exclu des statistiques (PROPOSITION). */
  async function skipRound(roomId: string, actorId: string) {
    await db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      const phase = effectivePhase(room);
      if (phase !== 'PLAYING' && phase !== 'VOTING') {
        throw new DomainError('INVALID_STATE', 'Seul un morceau en écoute ou en vote peut être passé.');
      }
      const round = await currentRound(tx, room);
      if (!round) throw new DomainError('INVALID_STATE', 'Manche introuvable.');
      await tx.delete(votes).where(eq(votes.roundId, round.id));
      await tx.update(gameRounds).set({ status: 'skipped' }).where(eq(gameRounds.id, round.id));
      await tx.update(songSelections).set({ status: 'skipped' }).where(eq(songSelections.id, round.songSelectionId));
      await logEvent(tx, roomId, actorId, 'game.round_skipped', { roundNumber: room.currentRoundNumber });
      await advanceToNext(tx, room);
    });
  }

  /**
   * Commande MDJ : exclusion. Avant lancement : le joueur sort de la ROOM (ses morceaux sont retirés).
   * Après lancement (PROPOSITION) : traité comme un départ, il reste dans les calculs.
   */
  async function excludePlayer(roomId: string, actorId: string, targetId: string): Promise<'EXCLUDED' | 'LEFT'> {
    return db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      if (targetId === actorId) throw new DomainError('INVALID_STATE', 'Le MDJ ne peut pas s’exclure.');
      const [target] = await tx
        .select()
        .from(players)
        .where(and(eq(players.id, targetId), eq(players.roomId, roomId)))
        .limit(1);
      if (!target || !canInteract(target)) throw new DomainError('NOT_FOUND', 'Joueur introuvable.');
      const preLaunch = room.status === 'LOBBY' || room.status === 'SELECTION';
      if (!preLaunch && !IN_GAME.includes(room.status)) {
        throw new DomainError('INVALID_STATE', 'La partie est terminée.');
      }
      const status = preLaunch ? 'EXCLUDED' : 'LEFT';
      await tx.update(players).set({ status }).where(eq(players.id, targetId));
      if (preLaunch) await tx.delete(songSelections).where(eq(songSelections.ownerPlayerId, targetId));
      await setRoom(tx, roomId, {});
      await logEvent(tx, roomId, actorId, 'player.excluded', { playerId: targetId, status });
      await shortenVotingIfComplete(tx, await lockRoom(tx, roomId));
      return status;
    });
  }

  /**
   * Commande MDJ : nouvelle partie dans la même ROOM (VALIDÉ par Tim le 30/11/2026).
   * Conservés : ROOM, code, joueurs, photos, accessoires, réglages.
   * Supprimés : sélections, file, manches, votes, journal de score ; scores et tirage Malicieux remis à zéro.
   * Les inscriptions se rouvrent ; le récapitulatif précédent n'est plus consultable.
   */
  async function newGame(roomId: string, actorId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      if (room.status !== 'FINISHED') throw new DomainError('INVALID_STATE', 'La partie n’est pas terminée.');
      await tx.delete(scoreEvents).where(eq(scoreEvents.roomId, roomId));
      await tx.delete(gameRounds).where(eq(gameRounds.roomId, roomId)); // votes supprimés en cascade
      await tx.delete(songSelections).where(eq(songSelections.roomId, roomId));
      await tx
        .update(players)
        .set({ scoreTotal: 0, requiredSongCount: 0, isMaliciousBonusSelected: false })
        .where(eq(players.roomId, roomId));
      await setRoom(tx, roomId, {
        status: 'LOBBY',
        currentRoundNumber: 0,
        phaseDeadlineAt: null,
        pausedPhase: null,
        pausedRemainingMs: null,
        startedAt: null,
        finishedAt: null,
      });
      await logEvent(tx, roomId, actorId, 'game.new_game');
    });
  }

  /** Commande MDJ : correction de score tracée. */
  async function adjustScore(roomId: string, actorId: string, playerId: string, delta: number, reason: string) {
    await db.transaction(async (tx) => {
      const room = await lockRoom(tx, roomId);
      assertHost(room, actorId);
      if (!IN_GAME.includes(room.status) && room.status !== 'FINISHED') {
        throw new DomainError('INVALID_STATE', 'Aucune partie en cours.');
      }
      const target = await participantOrThrow(tx, roomId, playerId).catch(() => {
        throw new DomainError('NOT_FOUND', 'Joueur introuvable.');
      });
      await tx.insert(scoreEvents).values({
        roomId,
        playerId: target.id,
        pointsDelta: delta,
        reason: `manual: ${reason}`,
        actorPlayerId: actorId,
      });
      await tx
        .update(players)
        .set({ scoreTotal: sql`${players.scoreTotal} + ${delta}` })
        .where(eq(players.id, target.id));
      await setRoom(tx, roomId, {});
      // Correction après la fin : l'historique des comptes suit le score corrigé.
      if (room.status === 'FINISHED') await history.recordFinishedGame(tx, roomId);
      await logEvent(tx, roomId, actorId, 'score.adjusted', { playerId: target.id, delta, reason });
    });
  }

  // ---------- Lecture de l'état (DTO) ----------

  async function leaderboard(room: RoomRow, list: PlayerRow[]): Promise<LeaderboardEntry[]> {
    const roomId = room.id;
    const correct = await db
      .select({ voter: votes.voterPlayerId, n: sql<number>`count(*)` })
      .from(votes)
      .innerJoin(gameRounds, eq(gameRounds.id, votes.roundId))
      .where(
        and(
          eq(gameRounds.roomId, roomId),
          eq(gameRounds.status, 'revealed'),
          isNotNull(votes.confirmedAt),
          eq(votes.isOwnerDecoy, false),
          eq(votes.guessedPlayerId, gameRounds.ownerPlayerId),
        ),
      )
      .groupBy(votes.voterPlayerId);
    const correctBy = new Map(correct.map((c) => [c.voter, Number(c.n)]));
    return rankPlayers(
      list.filter(isParticipantIn(room)).map((p) => ({ playerId: p.id, score: p.scoreTotal, correctAnswers: correctBy.get(p.id) ?? 0 })),
    );
  }

  async function revealData(room: RoomRow, round: GameRoundRow, list: PlayerRow[]): Promise<RevealData> {
    const participantIds = list.filter(isParticipantIn(room)).map((p) => p.id);
    const confirmed = await db
      .select()
      .from(votes)
      .where(and(eq(votes.roundId, round.id), isNotNull(votes.confirmedAt)));
    const outcome = computeRound({
      ownerId: round.ownerPlayerId,
      participantIds,
      confirmedVotes: new Map(confirmed.map((v) => [v.voterPlayerId, v.guessedPlayerId])),
    });
    const settings = parseStoredSettings(room.settings);
    return {
      roundNumber: round.roundNumber,
      skipped: false,
      ownerId: round.ownerPlayerId,
      votes: confirmed
        .filter((v) => !v.isOwnerDecoy)
        .map((v) => ({ voterId: v.voterPlayerId, guessedId: v.guessedPlayerId })),
      correctVoterIds: outcome.correctVoterIds,
      ownerPoints: outcome.ownerPoints,
      pointsDelta: outcome.pointsDelta,
      sips: settings.mode === 'ADULT' ? computeSips(settings.adultVariant, round.ownerPlayerId, outcome) : null,
    };
  }

  /** Fin de partie : récapitulatif de toutes les manches et statistiques. Publié seulement une fois FINISHED. */
  async function finalSummary(room: RoomRow, list: PlayerRow[]): Promise<FinalSummary> {
    const participants = list.filter(isParticipantIn(room)).map((p) => p.id);
    const rows = await db
      .select({ round: gameRounds, sel: songSelections })
      .from(gameRounds)
      .innerJoin(songSelections, eq(songSelections.id, gameRounds.songSelectionId))
      .where(eq(gameRounds.roomId, room.id))
      .orderBy(asc(gameRounds.roundNumber));
    const roundIds = rows.map((r) => r.round.id);
    const allVotes = roundIds.length
      ? await db
          .select()
          .from(votes)
          .where(and(inArray(votes.roundId, roundIds), isNotNull(votes.confirmedAt), eq(votes.isOwnerDecoy, false)))
      : [];
    const statsRounds: StatsRound[] = [];
    const recaps: RoundRecap[] = [];
    for (const { round, sel } of rows) {
      const confirmedVotes = new Map(
        allVotes.filter((v) => v.roundId === round.id).map((v) => [v.voterPlayerId, v.guessedPlayerId] as const),
      );
      const skipped = round.status === 'skipped';
      const outcome = computeRound({ ownerId: round.ownerPlayerId, participantIds: participants, confirmedVotes });
      statsRounds.push({ ownerId: round.ownerPlayerId, skipped, confirmedVotes });
      recaps.push({
        roundNumber: round.roundNumber,
        title: sel.title,
        artistName: sel.artistName,
        artworkUrl: sel.artworkUrl,
        appleMusicUrl: catalog.songUrl?.(sel.appleCatalogSongId) ?? null,
        ownerId: round.ownerPlayerId,
        status: skipped ? 'skipped' : 'played',
        correctVoterIds: skipped ? [] : outcome.correctVoterIds,
        ownerPoints: skipped ? 0 : outcome.ownerPoints,
      });
    }
    const songsSubmitted = new Map<string, number>();
    for (const { sel } of rows) songsSubmitted.set(sel.ownerPlayerId, (songsSubmitted.get(sel.ownerPlayerId) ?? 0) + 1);
    return {
      stats: computeFinalStats({ participantIds: participants, rounds: statsRounds, songsSubmitted }),
      rounds: recaps,
    };
  }

  /** État public de la partie. Le propriétaire n'apparaît qu'en phase de révélation. */
  async function getPublicGame(room: RoomRow, list: PlayerRow[]): Promise<PublicGameState | null> {
    if (!IN_GAME.includes(room.status) && room.status !== 'FINISHED') return null;
    const rounds = await db
      .select({ n: gameRounds.roundNumber })
      .from(gameRounds)
      .where(eq(gameRounds.roomId, room.id));
    const round = await currentRound(db, room);
    const phase = (effectivePhase(room) ?? 'FINISHED') as GamePhase;
    let song: PublicGameState['song'] = null;
    let listeningDurationMs: number | null = null;
    if (round && phase !== 'FINISHED') {
      const [sel] = await db.select().from(songSelections).where(eq(songSelections.id, round.songSelectionId));
      if (sel) {
        song = {
          title: sel.title,
          artistName: sel.artistName,
          albumName: sel.albumName,
          artworkUrl: sel.artworkUrl,
          appleMusicUrl: catalog.songUrl?.(sel.appleCatalogSongId) ?? null,
        };
        listeningDurationMs = sel.previewDurationMs ?? FALLBACK_PREVIEW_DURATION_MS;
      }
    }
    const confirmedVoterIds =
      round && (phase === 'VOTING' || phase === 'PLAYING')
        ? (
            await db
              .select({ id: votes.voterPlayerId })
              .from(votes)
              .where(and(eq(votes.roundId, round.id), isNotNull(votes.confirmedAt)))
          ).map((v) => v.id)
        : [];
    const showReveal = round && round.status === 'revealed' && (phase === 'REVEAL' || phase === 'INTERMISSION');
    return {
      roundNumber: room.currentRoundNumber,
      totalRounds: rounds.length,
      phase,
      paused: room.status === 'PAUSED',
      deadlineAt: room.phaseDeadlineAt?.toISOString() ?? null,
      serverNow: now().toISOString(),
      pausedRemainingMs: room.status === 'PAUSED' ? room.pausedRemainingMs : null,
      playbackStarted: !!round?.playbackStartedAt,
      listeningDurationMs,
      song,
      confirmedVoterIds,
      reveal: showReveal ? await revealData(room, round, list) : null,
      leaderboard: await leaderboard(room, list),
      final: room.status === 'FINISHED' ? await finalSummary(room, list) : null,
    };
  }

  /** Parties privées de l'état joueur : son vote, et la lecture pour le MDJ. */
  async function getPrivateGame(
    room: RoomRow,
    player: PlayerRow,
  ): Promise<{ currentVote: CurrentVote | null; hostPlayback: HostPlayback | null; phonePlayback: PhonePlayback | null }> {
    const none = { currentVote: null, hostPlayback: null, phonePlayback: null };
    if (!IN_GAME.includes(room.status)) return none;
    const round = await currentRound(db, room);
    if (!round) return none;
    const [vote] = await db
      .select()
      .from(votes)
      .where(and(eq(votes.roundId, round.id), eq(votes.voterPlayerId, player.id)))
      .limit(1);
    let hostPlayback: HostPlayback | null = null;
    if (room.hostPlayerId === player.id) {
      const [sel] = await db.select().from(songSelections).where(eq(songSelections.id, round.songSelectionId));
      if (sel) {
        const song = await catalog.getSong(sel.appleCatalogSongId);
        hostPlayback = {
          roundNumber: round.roundNumber,
          catalogId: sel.appleCatalogSongId,
          previewUrl: song?.previewUrl ?? null,
          durationMs: sel.previewDurationMs ?? FALLBACK_PREVIEW_DURATION_MS,
          shouldPlay: room.status === 'PLAYING',
        };
      }
    }
    // Mode téléphones seuls (le MDJ joue, demande de Tim 01/12/2026) : les autres joueurs entendent aussi
    // l'extrait, seulement pendant l'écoute (le titre est alors déjà public ; jamais le propriétaire).
    let phonePlayback: PhonePlayback | null = null;
    if (room.status === 'PLAYING' && room.hostPlayerId !== player.id && hostIsPlayer(parseStoredSettings(room.settings))) {
      const [sel] = await db.select().from(songSelections).where(eq(songSelections.id, round.songSelectionId));
      const song = sel ? await catalog.getSong(sel.appleCatalogSongId) : null;
      phonePlayback = {
        roundNumber: round.roundNumber,
        previewUrl: song?.previewUrl ?? null,
        startedAt: round.playbackStartedAt ? round.playbackStartedAt.toISOString() : null,
      };
    }
    return {
      currentVote: vote
        ? { roundNumber: round.roundNumber, guessedPlayerId: vote.guessedPlayerId, confirmed: !!vote.confirmedAt }
        : null,
      hostPlayback,
      phonePlayback,
    };
  }

  /** Rooms avec une échéance en cours (reprise des minuteurs au démarrage du serveur). */
  async function roomsWithDeadline(): Promise<Array<{ id: string; deadline: Date }>> {
    const rows = await db
      .select({ id: rooms.id, deadline: rooms.phaseDeadlineAt })
      .from(rooms)
      .where(and(inArray(rooms.status, [...TIMED_PHASES]), isNotNull(rooms.phaseDeadlineAt), ne(rooms.status, 'CLOSED')));
    return rows.filter((r): r is { id: string; deadline: Date } => r.deadline !== null);
  }

  async function getDeadline(roomId: string): Promise<Date | null> {
    const [r] = await db
      .select({ d: rooms.phaseDeadlineAt, s: rooms.status })
      .from(rooms)
      .where(eq(rooms.id, roomId));
    return r && TIMED_PHASES.includes(r.s) ? r.d : null;
  }

  return {
    start,
    tick,
    playbackEvent,
    castVote,
    confirmVote,
    pause,
    autoPauseIfHost,
    checkVotingComplete,
    resume,
    restartRound,
    skipRound,
    excludePlayer,
    adjustScore,
    newGame,
    getPublicGame,
    getPrivateGame,
    roomsWithDeadline,
    getDeadline,
  };
}

export type GameService = ReturnType<typeof createGameService>;
