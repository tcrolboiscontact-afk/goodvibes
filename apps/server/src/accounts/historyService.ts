import {
  computeAccountStats,
  computeFinalStats,
  computePlayerGameFacts,
  earnedAchievementKeys,
  hostIsPlayer,
  parseStoredSettings,
  rankPlayers,
  type AccountStats,
  type HistoryRoundInput,
  type PlayerGameRecord,
  type StatKey,
} from '@musicover/shared';
import { and, asc, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { gameRounds, players, rooms, songSelections, userAchievements, userGameSongs, userGames, votes } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { creditAchievements, creditGame } from './wallet.js';
import { loadOnlineStats } from './onlineStats.js';

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Nombre maximal de parties relues pour la page de compte (bornage de la requête). */
const MAX_HISTORY_GAMES = 1000;

export interface HistoryServiceOptions {
  /** Photo d'un artiste (catalogue Apple Music) ; absent ou null : le client montre ses pochettes. */
  artistImage?: (artistName: string) => Promise<string | null>;
  /** Délai maximal accordé aux photos d'artistes avant de répondre sans elles. */
  artistImageTimeoutMs?: number;
}

/** Ajoute les photos des artistes favoris quand la source en fournit ; jamais bloquant ni en erreur. */
export async function addArtistImages(
  stats: AccountStats,
  lookup: ((artistName: string) => Promise<string | null>) | undefined,
  timeoutMs = 2500,
): Promise<AccountStats> {
  if (!lookup || stats.topArtists.length === 0) return stats;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const images = await Promise.all(stats.topArtists.map((a) => Promise.race([lookup(a.name).catch(() => null), timeout])));
    return { ...stats, topArtists: stats.topArtists.map((a, i) => ({ ...a, imageUrl: images[i] ?? null })) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Historique des parties par compte (demande de Tim, 01/12/2026).
 * Seuls les joueurs liés à un compte Google sont enregistrés ; les invités n'ont pas d'historique.
 */
export function createHistoryService(opts: HistoryServiceOptions = {}) {
  /**
   * Enregistre (ou remplace, si une correction de score arrive après la fin) l'instantané de la
   * partie terminée pour chaque participant connecté à un compte. Idempotent.
   */
  async function recordFinishedGame(tx: Tx, roomId: string): Promise<void> {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!room || room.status !== 'FINISHED' || !room.startedAt || !room.finishedAt) return;
    const settings = parseStoredSettings(room.settings);
    const hostPlays = hostIsPlayer(settings);
    const list = await tx.select().from(players).where(eq(players.roomId, roomId)).orderBy(asc(players.joinedAt), asc(players.id));
    const participants = list.filter((p) => p.status !== 'EXCLUDED' && (hostPlays || !p.isHost));
    const linked = participants.filter((p) => p.userId);
    if (linked.length === 0) return;

    const rows = await tx
      .select({ round: gameRounds, sel: songSelections })
      .from(gameRounds)
      .innerJoin(songSelections, eq(songSelections.id, gameRounds.songSelectionId))
      .where(eq(gameRounds.roomId, roomId))
      .orderBy(asc(gameRounds.roundNumber));
    const roundIds = rows.map((r) => r.round.id);
    const allVotes = roundIds.length
      ? await tx
          .select()
          .from(votes)
          .where(and(inArray(votes.roundId, roundIds), isNotNull(votes.confirmedAt), eq(votes.isOwnerDecoy, false)))
      : [];
    const rounds: HistoryRoundInput[] = rows.map(({ round, sel }) => ({
      ownerId: round.ownerPlayerId,
      skipped: round.status === 'skipped',
      confirmedVotes: new Map(
        allVotes.filter((v) => v.roundId === round.id).map((v) => [v.voterPlayerId, v.guessedPlayerId] as const),
      ),
      song: { catalogId: sel.appleCatalogSongId, title: sel.title, artistName: sel.artistName, artworkUrl: sel.artworkUrl },
    }));

    const participantIds = participants.map((p) => p.id);
    const facts = new Map(participantIds.map((id) => [id, computePlayerGameFacts(id, participantIds, rounds)]));
    // Même classement que l'écran de fin : points, puis bonnes réponses (GAME_RULES §5).
    const ranked = rankPlayers(
      participants.map((p) => ({ playerId: p.id, score: p.scoreTotal, correctAnswers: facts.get(p.id)?.correctGuesses ?? 0 })),
    );
    const rankOf = new Map(ranked.map((r) => [r.playerId, r.rank]));
    const songsSubmitted = new Map<string, number>();
    for (const r of rounds) songsSubmitted.set(r.ownerId, (songsSubmitted.get(r.ownerId) ?? 0) + 1);
    const finalStats = computeFinalStats({ participantIds, rounds, songsSubmitted });

    for (const p of linked) {
      const f = facts.get(p.id)!;
      const record: Omit<PlayerGameRecord, 'songs'> = {
        ...f,
        finishedAt: room.finishedAt,
        mode: settings.mode,
        malicious: settings.malicious,
        wasHost: p.isHost,
        playerCount: participants.length,
        score: p.scoreTotal,
        rank: rankOf.get(p.id) ?? participants.length,
        awards: finalStats.filter((s) => s.playerIds.includes(p.id)).map((s) => s.key),
      };
      const userId = p.userId!;
      await tx
        .delete(userGames)
        .where(and(eq(userGames.userId, userId), eq(userGames.roomId, roomId), eq(userGames.startedAt, room.startedAt)));
      const [game] = await tx
        .insert(userGames)
        .values({
          userId,
          roomId,
          startedAt: room.startedAt,
          finishedAt: record.finishedAt,
          mode: record.mode,
          malicious: record.malicious,
          wasHost: record.wasHost,
          playerCount: record.playerCount,
          roundsPlayed: record.roundsPlayed,
          score: record.score,
          rank: record.rank,
          correctGuesses: record.correctGuesses,
          guessOpportunities: record.guessOpportunities,
          songsBrought: f.songs.length,
          timesFound: record.timesFound,
          timesFoundPossible: record.timesFoundPossible,
          awards: record.awards,
        })
        .returning({ id: userGames.id });
      if (game && f.songs.length) {
        await tx.insert(userGameSongs).values(
          f.songs.map((s) => ({
            userGameId: game.id,
            appleCatalogSongId: s.catalogId,
            title: s.title,
            artistName: s.artistName,
            artworkUrl: s.artworkUrl,
            skipped: s.skipped,
            foundCount: s.foundCount,
            voterCount: s.voterCount,
          })),
        );
      }
      // Disques gagnés (boutique) : calculés ici, à partir des seules données du serveur.
      await creditGame(tx, userId, `${roomId}:${room.startedAt.toISOString()}`, room.finishedAt, record);
      await syncAchievements(tx, userId, roomId);
    }
  }

  /**
   * Débloque les succès dont la condition est remplie par l'historique (idempotent : un succès
   * déjà acquis garde sa date et sa partie d'origine). roomId : partie qui vient de se terminer.
   */
  async function syncAchievements(db: Db | Tx, userId: string, roomId: string | null): Promise<string[]> {
    const [records, online] = await Promise.all([loadRecords(db, userId), loadOnlineStats(db, userId)]);
    const earned = earnedAchievementKeys(records, online);
    if (earned.length === 0) return [];
    const added = await db
      .insert(userAchievements)
      .values(earned.map((achievementKey) => ({ userId, achievementKey, roomId })))
      .onConflictDoNothing()
      .returning({ key: userAchievements.achievementKey });
    await creditAchievements(db, userId);
    return added.map((a) => a.key);
  }

  /** Parties terminées d'un compte, les plus récentes d'abord (bornées à MAX_HISTORY_GAMES). */
  async function loadRecords(db: Db | Tx, userId: string): Promise<PlayerGameRecord[]> {
    const games = await db
      .select()
      .from(userGames)
      .where(eq(userGames.userId, userId))
      .orderBy(desc(userGames.finishedAt))
      .limit(MAX_HISTORY_GAMES);
    const ids = games.map((g) => g.id);
    const songs = ids.length ? await db.select().from(userGameSongs).where(inArray(userGameSongs.userGameId, ids)) : [];
    return games.map((g) => ({
      finishedAt: g.finishedAt,
      mode: g.mode === 'ADULT' ? 'ADULT' : 'BASIC',
      malicious: g.malicious,
      wasHost: g.wasHost,
      playerCount: g.playerCount,
      roundsPlayed: g.roundsPlayed,
      score: g.score,
      rank: g.rank,
      correctGuesses: g.correctGuesses,
      guessOpportunities: g.guessOpportunities,
      timesFound: g.timesFound,
      timesFoundPossible: g.timesFoundPossible,
      awards: g.awards as StatKey[],
      songs: songs
        .filter((s) => s.userGameId === g.id)
        .map((s) => ({
          catalogId: s.appleCatalogSongId,
          title: s.title,
          artistName: s.artistName,
          artworkUrl: s.artworkUrl,
          skipped: s.skipped,
          foundCount: s.foundCount,
          voterCount: s.voterCount,
        })),
    }));
  }

  /** Statistiques agrégées d'un compte (page « Mon compte »). */
  async function statsFor(db: Db, userId: string): Promise<AccountStats> {
    return addArtistImages(computeAccountStats(await loadRecords(db, userId)), opts.artistImage, opts.artistImageTimeoutMs);
  }

  /** Efface tout l'historique d'un compte (le compte lui-même est conservé). */
  async function clear(db: Db, userId: string): Promise<void> {
    await db.delete(userGames).where(eq(userGames.userId, userId));
  }

  return { recordFinishedGame, loadRecords, syncAchievements, statsFor, clear };
}

export type HistoryService = ReturnType<typeof createHistoryService>;
