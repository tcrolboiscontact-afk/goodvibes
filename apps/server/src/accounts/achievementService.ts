import {
  ACHIEVEMENTS,
  DAILY_GAME_CAP,
  EQUIPPABLE_KINDS,
  NO_COSMETICS,
  achievementValues,
  cosmeticId,
  findCosmetic,
  priceOf,
  rewardIds,
  type AccountAchievements,
  type EquipCosmeticsBody,
  type EquippableKind,
  type EquippedCosmetics,
  type PurchaseBody,
  type PurchaseResult,
  type ShopState,
  isVipActive,
  vipCosmeticIds,
  starterCosmeticIds,
  legacyAvatarGrantIds,
} from '@musicover/shared';
import { and, eq, gte, ne, sql } from 'drizzle-orm';
import { players, rooms, userAchievements, userCosmetics, profileColumns, userProfiles, userWallets, walletTransactions, type UserProfileRow } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import type { HistoryService } from './historyService.js';
import { gameEarningsBefore, readWallet } from './wallet.js';
import { everyCosmeticId, grantCreatorPerks, isCreator } from './creators.js';
import { loadOnlineStats } from './onlineStats.js';
import { isVip } from './vip.js';

/** Colonnes de user_profiles par catégorie équipable. */
const COLUMN = {
  title: 'equippedTitle',
  nameEffect: 'equippedNameEffect',
  banner: 'equippedBanner',
  frame: 'equippedFrame',
  podium: 'equippedPodium',
} as const satisfies Record<EquippableKind, keyof UserProfileRow>;

/** Cosmétiques équipés lus dans le profil, clés revalidées contre le catalogue. */
export function equippedFromProfile(
  p: (Pick<UserProfileRow, (typeof COLUMN)[EquippableKind]> & Partial<Pick<UserProfileRow, 'vipSince' | 'vipUntil'>>) | null | undefined,
): EquippedCosmetics {
  if (!p) return { ...NO_COSMETICS };
  const out: EquippedCosmetics = { ...NO_COSMETICS };
  for (const kind of EQUIPPABLE_KINDS) out[kind] = findCosmetic(kind, p[COLUMN[kind]])?.key ?? null;
  // Statut VIP (logo diamant) : calculé ici, jamais choisi par le client.
  if (isVipActive({ vipSince: p.vipSince ?? null, vipUntil: p.vipUntil ?? null })) out.vip = true;
  return out;
}

/** Ne garde équipé que ce qui est possédé (catalogue ou succès modifiés depuis, etc.). */
function onlyOwned(e: EquippedCosmetics, owned: ReadonlySet<string>): EquippedCosmetics {
  const out: EquippedCosmetics = { ...NO_COSMETICS, ...(e.vip ? { vip: true } : {}) };
  for (const kind of EQUIPPABLE_KINDS) {
    const key = e[kind];
    out[kind] = key && owned.has(cosmeticId(kind, key)) ? key : null;
  }
  return out;
}

/**
 * Succès, garde-robe et boutique (demandes de Tim, 01/12/2026). Le serveur décide seul de ce qui
 * est débloqué, possédé et équipé ; il calcule les prix et débite le porte-monnaie.
 */
export function createAchievementService(db: Db, history: HistoryService, now: () => Date = () => new Date()) {
  async function unlockedKeys(userId: string): Promise<Map<string, Date>> {
    const rows = await db.select().from(userAchievements).where(eq(userAchievements.userId, userId));
    return new Map(rows.map((r) => [r.achievementKey, r.unlockedAt]));
  }

  /** Cosmétiques possédés (« kind:key ») : récompenses de succès et achats. */
  async function ownedIds(userId: string, unlocked?: Map<string, Date>): Promise<Set<string>> {
    // Créateurs : tout, cachés compris (décidé côté serveur, voir creators.ts).
    if (await isCreator(db, userId)) return new Set(everyCosmeticId());
    const [keys, bought, vip] = await Promise.all([
      unlocked ? Promise.resolve(unlocked) : unlockedKeys(userId),
      db.select({ kind: userCosmetics.kind, key: userCosmetics.key }).from(userCosmetics).where(eq(userCosmetics.userId, userId)),
      isVip(db, userId, now()),
    ]);
    const boughtIds = bought.map((b) => cosmeticId(b.kind as EquippableKind, b.key));
    return new Set([
      ...rewardIds([...keys.keys()]),
      ...boughtIds,
      // Anciennes pièces d'avatar SVG achetées (avant le 03/12/2026) : donnent les pièces illustrées.
      ...legacyAvatarGrantIds(boughtIds),
      // Exclusivités VIP : possédées tant que le statut est actif.
      ...(vip ? vipCosmeticIds() : []),
      // Offerts à tous (premier décor de Ma salle…).
      ...starterCosmeticIds(),
    ]);
  }

  async function profileOf(userId: string) {
    const [profile] = await db.select(profileColumns).from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1);
    return profile;
  }

  /** Progression de tous les succès et cosmétiques équipés. Rattrape les succès d'un historique antérieur. */
  async function overview(userId: string): Promise<AccountAchievements> {
    if (await isCreator(db, userId)) await grantCreatorPerks(db, userId);
    await history.syncAchievements(db, userId, null);
    const [records, online, unlocked, profile] = await Promise.all([
      history.loadRecords(db, userId),
      loadOnlineStats(db, userId),
      unlockedKeys(userId),
      profileOf(userId),
    ]);
    const values = achievementValues(records, online);
    const owned = await ownedIds(userId, unlocked);
    return {
      achievements: ACHIEVEMENTS.map((d) => {
        const at = unlocked.get(d.key);
        return {
          key: d.key,
          // Un succès acquis reste plein, même après effacement de l'historique.
          current: at ? d.target : Math.min(values[d.key] ?? 0, d.target),
          target: d.target,
          unlockedAt: at ? at.toISOString() : null,
        };
      }),
      equipped: onlyOwned(equippedFromProfile(profile), owned),
    };
  }

  /** Porte-monnaie, cosmétiques possédés et équipés, gains du jour. */
  async function shop(userId: string): Promise<ShopState> {
    if (await isCreator(db, userId)) await grantCreatorPerks(db, userId);
    await history.syncAchievements(db, userId, null);
    const [wallet, owned, profile, earned] = await Promise.all([
      readWallet(db, userId),
      ownedIds(userId),
      profileOf(userId),
      gameEarningsBefore(db, userId, now()),
    ]);
    return {
      wallet,
      owned: [...owned].sort(),
      equipped: onlyOwned(equippedFromProfile(profile), owned),
      daily: { earned, cap: DAILY_GAME_CAP },
    };
  }

  /**
   * Achat : prix lu dans le catalogue du serveur, débit conditionnel (jamais de solde négatif),
   * possession et journal dans la même transaction. Un double clic ne débite qu'une fois.
   */
  async function purchase(userId: string, body: PurchaseBody): Promise<PurchaseResult> {
    const item = findCosmetic(body.kind, body.key);
    if (!item) throw new DomainError('VALIDATION', 'Cosmétique inconnu.');
    const price = priceOf(item);
    if (!price) throw new DomainError('FORBIDDEN', 'Ce cosmétique ne s’achète pas : il se débloque par un succès.');
    const id = cosmeticId(item.kind, item.key);
    if ((await ownedIds(userId)).has(id)) throw new DomainError('CONFLICT', 'Tu possèdes déjà ce cosmétique.');

    await db.transaction(async (tx) => {
      const added = await tx
        .insert(userCosmetics)
        .values({ userId, kind: item.kind, key: item.key })
        .onConflictDoNothing()
        .returning({ key: userCosmetics.key });
      if (added.length === 0) throw new DomainError('CONFLICT', 'Tu possèdes déjà ce cosmétique.');
      const column = price.currency === 'gold' ? userWallets.gold : userWallets.diamond;
      const debited = await tx
        .update(userWallets)
        .set({ [price.currency]: sql`${column} - ${price.amount}`, updatedAt: now() })
        .where(and(eq(userWallets.userId, userId), gte(column, price.amount)))
        .returning({ userId: userWallets.userId });
      if (debited.length === 0) throw new DomainError('INSUFFICIENT_FUNDS', 'Pas assez de Disques pour cet achat.');
      await tx.insert(walletTransactions).values({
        userId,
        reason: 'purchase',
        ref: id,
        gold: price.currency === 'gold' ? -price.amount : 0,
        diamond: price.currency === 'diamond' ? -price.amount : 0,
      });
    });
    return { wallet: await readWallet(db, userId), owned: [...(await ownedIds(userId))].sort() };
  }

  /**
   * Équipe (clé) ou retire (null) un cosmétique par catégorie ; un champ absent reste inchangé.
   * Refuse un cosmétique inconnu ou non possédé. Renvoie les ROOM ouvertes du compte, à resynchroniser.
   */
  async function equip(userId: string, wanted: EquipCosmeticsBody): Promise<string[]> {
    const owned = await ownedIds(userId);
    const set: Partial<Record<(typeof COLUMN)[EquippableKind], string | null>> = {};
    for (const kind of EQUIPPABLE_KINDS) {
      const key = wanted[kind];
      if (key === undefined) continue;
      if (key !== null) {
        if (!findCosmetic(kind, key)) throw new DomainError('VALIDATION', 'Cosmétique inconnu.');
        if (!owned.has(cosmeticId(kind, key))) throw new DomainError('FORBIDDEN', 'Ce cosmétique n’est pas encore à toi.');
      }
      set[COLUMN[kind]] = key;
    }
    if (Object.keys(set).length === 0) return [];
    await db
      .update(userProfiles)
      .set({ ...set, updatedAt: now() })
      .where(eq(userProfiles.userId, userId));
    const open = await db
      .selectDistinct({ roomId: players.roomId })
      .from(players)
      .innerJoin(rooms, eq(rooms.id, players.roomId))
      .where(and(eq(players.userId, userId), ne(rooms.status, 'CLOSED')));
    return open.map((r) => r.roomId);
  }

  /** Collection visible par les amis : possédés et équipés. */
  async function collection(userId: string): Promise<{ owned: string[]; equipped: EquippedCosmetics }> {
    const [owned, profile] = await Promise.all([ownedIds(userId), profileOf(userId)]);
    return { owned: [...owned].sort(), equipped: onlyOwned(equippedFromProfile(profile), owned) };
  }

    /** Clés des succès obtenus (étagère à trophées de Ma salle). */
  async function unlockedAchievements(userId: string): Promise<Set<string>> {
    return new Set((await unlockedKeys(userId)).keys());
  }

  return { overview, shop, purchase, equip, ownedIds, collection, unlockedAchievements };
}

export type AchievementService = ReturnType<typeof createAchievementService>;
