import { ACHIEVEMENTS, COSMETIC_KINDS, cosmeticId, cosmeticsOf } from '@musicover/shared';
import { eq, sql } from 'drizzle-orm';
import { userAchievements, userWallets, users } from '../db/schema.js';
import type { Db } from '../db/types.js';

/**
 * Comptes créateurs du jeu (demande de Tim, 01/12/2026) : désignés ici, côté serveur uniquement,
 * par leur code ami (unique et attribué par le serveur). Aucun client ne peut se l'attribuer.
 * Ils possèdent tous les cosmétiques, cachés compris (titre et effet « Créateur »), tous les
 * succès, et un porte-monnaie maintenu à un très gros solde. Les autres comptes ne changent pas.
 */
export const CREATOR_FRIEND_CODES: ReadonlySet<string> = new Set(['7E095153', 'F03B6785']);

/** Solde minimal des créateurs, remis à niveau à chaque consultation de la boutique. */
export const CREATOR_WALLET = { gold: 1_000_000, diamond: 100_000 } as const;

/** Tous les cosmétiques, cachés compris (« kind:key »). */
export function everyCosmeticId(): string[] {
  return COSMETIC_KINDS.flatMap((k) => cosmeticsOf(k).map((c) => cosmeticId(c.kind, c.key)));
}

export async function isCreator(db: Db, userId: string): Promise<boolean> {
  const [u] = await db.select({ code: users.friendCode }).from(users).where(eq(users.id, userId)).limit(1);
  return !!u && CREATOR_FRIEND_CODES.has(u.code);
}

/** Débloque tous les succès et remet le porte-monnaie au niveau créateur (idempotent). */
export async function grantCreatorPerks(db: Db, userId: string): Promise<void> {
  await db
    .insert(userAchievements)
    .values(ACHIEVEMENTS.map((a) => ({ userId, achievementKey: a.key, roomId: null })))
    .onConflictDoNothing();
  await db
    .insert(userWallets)
    .values({ userId, gold: CREATOR_WALLET.gold, diamond: CREATOR_WALLET.diamond })
    .onConflictDoUpdate({
      target: userWallets.userId,
      set: {
        gold: sql`greatest(${userWallets.gold}, ${CREATOR_WALLET.gold})`,
        diamond: sql`greatest(${userWallets.diamond}, ${CREATOR_WALLET.diamond})`,
      },
    });
}

/**
 * Compte de test du mode en ligne (code ami de Tim, demande du 02/12/2026) : 30 s entre deux
 * parties en ligne et titre/artiste du morceau en cours visibles (petit œil). Côté serveur seulement.
 */
export const ONLINE_TESTER_FRIEND_CODES: ReadonlySet<string> = new Set(['7E095153']);

export async function isOnlineTester(db: Db, userId: string): Promise<boolean> {
  const [u] = await db.select({ code: users.friendCode }).from(users).where(eq(users.id, userId)).limit(1);
  return !!u && ONLINE_TESTER_FRIEND_CODES.has(u.code);
}

/**
 * Délai court entre deux parties en ligne pour certains comptes de test (code ami → délai).
 * 7E09-5153 : 30 s (et l'œil, ci-dessus). 7E4K-NRGJ, F03B-6785 et WKXZ-PAHW : 1 min, sans l'œil (demandes de Tim, 02/12/2026).
 */
export const ONLINE_COOLDOWN_OVERRIDES: ReadonlyMap<string, number> = new Map([
  ['7E095153', 30_000],
  ['7E4KNRGJ', 60_000],
  ['F03B6785', 60_000],
  ['WKXZPAHW', 60_000],
]);

export async function onlineCooldownOverride(db: Db, userId: string): Promise<number | null> {
  const [u] = await db.select({ code: users.friendCode }).from(users).where(eq(users.id, userId)).limit(1);
  return (u && ONLINE_COOLDOWN_OVERRIDES.get(u.code)) ?? null;
}
