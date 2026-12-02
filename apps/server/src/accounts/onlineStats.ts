import { computeOnlineStats, type OnlineAchievementStats } from '@musicover/shared';
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { onlineParticipations, onlineTracks, userCards, walletTransactions } from '../db/schema.js';
import type { Db } from '../db/types.js';
import type { Tx } from './historyService.js';

/**
 * Statistiques du mode en ligne d'un compte, pour les succès (02/12/2026). Trois requêtes
 * agrégées par la base : participations terminées (avec le nombre de joueurs de chaque partie),
 * cartes possédées par rareté, et gains « collection complétée » / « artiste reconnu » du journal.
 */
export async function loadOnlineStats(db: Db | Tx, userId: string): Promise<OnlineAchievementStats> {
  const [games, cards, rewards] = await Promise.all([
    db
      .select({
        rank: onlineParticipations.rank,
        correct: onlineParticipations.correct,
        players: sql<number>`(select count(*)::int from online_participations q where q.game_id = ${onlineParticipations.gameId})`,
      })
      .from(onlineParticipations)
      .where(and(eq(onlineParticipations.userId, userId), isNotNull(onlineParticipations.finishedAt)))
      .orderBy(asc(onlineParticipations.startedAt)),
    db
      .select({
        rarity: onlineTracks.rarity,
        distinct: sql<number>`count(*)::int`,
        copies: sql<number>`coalesce(sum(${userCards.count}), 0)::int`,
        maxCopies: sql<number>`coalesce(max(${userCards.count}), 0)::int`,
      })
      .from(userCards)
      .innerJoin(onlineTracks, eq(onlineTracks.id, userCards.trackId))
      .where(eq(userCards.userId, userId))
      .groupBy(onlineTracks.rarity),
    db
      .select({ reason: walletTransactions.reason, n: sql<number>`count(*)::int` })
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, userId), inArray(walletTransactions.reason, ['collection', 'artist'])))
      .groupBy(walletTransactions.reason),
  ]);
  const count = (reason: string) => Number(rewards.find((r) => r.reason === reason)?.n ?? 0);
  return computeOnlineStats({
    games: games.map((g) => ({ rank: g.rank, correct: g.correct, players: Number(g.players) })),
    cards: cards.map((c) => ({ rarity: c.rarity, distinct: Number(c.distinct), copies: Number(c.copies), maxCopies: Number(c.maxCopies) })),
    collectionsCompleted: count('collection'),
    artistsFound: count('artist'),
  });
}
