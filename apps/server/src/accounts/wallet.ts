import {
  ACHIEVEMENT_CURRENCY,
  capGameReward,
  findAchievement,
  gameReward,
  rewardOf,
  vipAmounts,
  VIP_RULES,
  type Amounts,
  type Wallet,
} from '@musicover/shared';
import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { userAchievements, userWallets, walletTransactions } from '../db/schema.js';
import type { Db } from '../db/types.js';
import type { Tx } from './historyService.js';
import { isVip } from './vip.js';

/**
 * Porte-monnaie des comptes (demande de Tim, 01/12/2026). Toute écriture passe par ici :
 * une ligne de journal (unique par motif et référence) puis la mise à jour du solde, dans la
 * transaction de l'appelant. Le client n'envoie jamais de montant.
 */

/** online : podium en ligne ; card : doublon de carte ; collection : collection complétée. */
export type WalletReason = 'game' | 'achievement' | 'purchase' | 'online' | 'card' | 'collection' | 'artist' | 'refund' | 'chest';

const DAY_MS = 24 * 3600_000;

export async function readWallet(db: Db | Tx, userId: string): Promise<Wallet> {
  const [w] = await db.select().from(userWallets).where(eq(userWallets.userId, userId)).limit(1);
  return { gold: w?.gold ?? 0, diamond: w?.diamond ?? 0 };
}

/**
 * Crédite (montants positifs) une seule fois par (motif, référence). Un VIP reçoit x2 en or et
 * x1,5 en diamant (demande de Tim, 02/12/2026). Renvoie les montants versés, ou false si ce gain
 * avait déjà été versé.
 */
export async function credit(
  db: Db | Tx,
  userId: string,
  reason: WalletReason,
  ref: string,
  amounts: Amounts,
  at?: Date,
): Promise<Amounts | false> {
  const base = { gold: Math.max(0, Math.floor(amounts.gold)), diamond: Math.max(0, Math.floor(amounts.diamond)) };
  const vip = (base.gold > 0 || base.diamond > 0) && (await isVip(db, userId, at ?? new Date()));
  const { gold, diamond } = vip ? vipAmounts(base) : base;
  const inserted = await db
    .insert(walletTransactions)
    .values({ userId, reason, ref, gold, diamond, ...(at ? { createdAt: at } : {}) })
    .onConflictDoNothing()
    .returning({ id: walletTransactions.id });
  if (inserted.length === 0) return false;
  if (gold === 0 && diamond === 0) return { gold, diamond };
  await db
    .insert(userWallets)
    .values({ userId, gold, diamond })
    .onConflictDoUpdate({
      target: userWallets.userId,
      set: {
        gold: sql`${userWallets.gold} + ${gold}`,
        diamond: sql`${userWallets.diamond} + ${diamond}`,
        updatedAt: new Date(),
      },
    });
  return { gold, diamond };
}

/** Gains de partie sur les 24 h qui précèdent `at`. */
export async function gameEarningsBefore(db: Db | Tx, userId: string, at: Date): Promise<Amounts> {
  const [row] = await db
    .select({
      gold: sql<number>`coalesce(sum(${walletTransactions.gold}), 0)`,
      diamond: sql<number>`coalesce(sum(${walletTransactions.diamond}), 0)`,
    })
    .from(walletTransactions)
    .where(
      and(
        eq(walletTransactions.userId, userId),
        eq(walletTransactions.reason, 'game'),
        gt(walletTransactions.createdAt, new Date(at.getTime() - DAY_MS)),
        sql`${walletTransactions.createdAt} <= ${at.toISOString()}`,
      ),
    );
  return { gold: Number(row?.gold ?? 0), diamond: Number(row?.diamond ?? 0) };
}

/** Gain d'une partie terminée, plafonné sur 24 h. Idempotent par partie. */
export async function creditGame(
  tx: Tx,
  userId: string,
  gameRef: string,
  finishedAt: Date,
  result: { rank: number; correctGuesses: number },
): Promise<void> {
  const earned = await gameEarningsBefore(tx, userId, finishedAt);
  // Plafond compté avant le bonus VIP : un VIP touche bien le double du plafond.
  const already = (await isVip(tx, userId, finishedAt))
    ? { gold: earned.gold / VIP_RULES.goldMultiplier, diamond: earned.diamond / VIP_RULES.diamondMultiplier }
    : earned;
  await credit(tx, userId, 'game', gameRef, capGameReward(gameReward(result), already), finishedAt);
}

/** Verse la récompense des succès acquis qui ne l'ont pas encore été (rattrapage compris). */
export async function creditAchievements(db: Db | Tx, userId: string): Promise<void> {
  const acquired = await db
    .select({ key: userAchievements.achievementKey })
    .from(userAchievements)
    .where(eq(userAchievements.userId, userId));
  if (acquired.length === 0) return;
  const paid = await db
    .select({ ref: walletTransactions.ref })
    .from(walletTransactions)
    .where(
      and(
        eq(walletTransactions.userId, userId),
        eq(walletTransactions.reason, 'achievement'),
        inArray(
          walletTransactions.ref,
          acquired.map((a) => a.key),
        ),
      ),
    );
  const done = new Set(paid.map((p) => p.ref));
  for (const { key } of acquired) {
    if (done.has(key)) continue;
    const def = findAchievement(key);
    const reward = def ? rewardOf(def) : null;
    if (!reward) continue;
    await credit(db, userId, 'achievement', key, ACHIEVEMENT_CURRENCY[reward.rarity]);
  }
}
