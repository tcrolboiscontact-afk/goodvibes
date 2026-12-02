import {
  CHEST_RULES,
  CHEST_SOURCES,
  planLoot,
  type ChestLoot,
  type ChestOpenResult,
  type ChestSource,
  type ChestsState,
  type ChestView,
  type RandomInt,
} from '@musicover/shared';
import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { credit, readWallet } from '../accounts/wallet.js';
import { userChests, userCosmetics, type OnlineTrackRow } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { toCardView } from '../online/collections.js';

export interface ChestServiceDeps {
  /** Cosmétiques possédés (« kind:key »), offerts et VIP compris. */
  ownedCosmetics: (userId: string) => Promise<Set<string>>;
  /** Carte du mode en ligne : tirage (mêmes chances qu'en partie) et ajout à la collection. */
  cards?: {
    draw: () => Promise<OnlineTrackRow | null>;
    grant: (userId: string, track: OnlineTrackRow, ref: string) => Promise<{ count: number; duplicateGold: number }>;
  };
  randomInt: RandomInt;
  log?: { error: (obj: unknown, msg?: string) => void };
  now?: () => Date;
}

type ChestRow = typeof userChests.$inferSelect;

const view = (r: ChestRow): ChestView => ({
  id: r.id,
  source: (CHEST_SOURCES as readonly string[]).includes(r.source) ? (r.source as ChestSource) : 'online_win',
  earnedAt: r.earnedAt.toISOString(),
});

/**
 * Coffres (demande de Tim, 02/12/2026). Gagnés par le moteur du mode en ligne, ouverts par le
 * joueur : le contenu est tiré à l'ouverture, ici, jamais par le client. Un coffre ne s'ouvre
 * qu'une fois (réservation atomique de la ligne), et ne s'achète pas.
 */
export function createChestService(db: Db, deps: ChestServiceDeps) {
  const now = deps.now ?? (() => new Date());

  /** Donne un coffre (une seule fois par compte et par partie). Renvoie true s'il est nouveau. */
  async function grant(userId: string, source: ChestSource, ref: string): Promise<boolean> {
    const rows = await db
      .insert(userChests)
      .values({ userId, source, ref: ref.slice(0, 120), earnedAt: now() })
      .onConflictDoNothing()
      .returning({ id: userChests.id });
    return rows.length > 0;
  }

  async function state(userId: string): Promise<ChestsState> {
    const [closed, opened] = await Promise.all([
      db.select().from(userChests).where(and(eq(userChests.userId, userId), isNull(userChests.openedAt))).orderBy(asc(userChests.earnedAt)),
      db
        .select()
        .from(userChests)
        .where(and(eq(userChests.userId, userId), isNotNull(userChests.openedAt)))
        .orderBy(desc(userChests.openedAt))
        .limit(10),
    ]);
    return {
      chests: closed.map(view),
      opened: opened.map((r) => ({ ...view(r), openedAt: r.openedAt!.toISOString(), loot: r.loot as ChestLoot })),
    };
  }

  async function unopened(userId: string): Promise<number> {
    const [row] = await db
      .select({ n: sql<number>`count(*)` })
      .from(userChests)
      .where(and(eq(userChests.userId, userId), isNull(userChests.openedAt)));
    return Number(row?.n ?? 0);
  }

  async function open(userId: string, chestId: string): Promise<ChestOpenResult> {
    const at = now();
    // Réservation : un seul appel gagne, même si le joueur touche deux fois.
    const [claimed] = await db
      .update(userChests)
      .set({ openedAt: at })
      .where(and(eq(userChests.id, chestId), eq(userChests.userId, userId), isNull(userChests.openedAt)))
      .returning();
    if (!claimed) {
      const [exists] = await db
        .select({ id: userChests.id })
        .from(userChests)
        .where(and(eq(userChests.id, chestId), eq(userChests.userId, userId)))
        .limit(1);
      throw exists ? new DomainError('CONFLICT', 'Ce coffre est déjà ouvert.') : new DomainError('NOT_FOUND', 'Coffre introuvable.');
    }
    const plan = planLoot(deps.randomInt, await deps.ownedCosmetics(userId));
    const ref = `chest:${claimed.id}`;
    const loot: ChestLoot = { gold: 0, diamond: 0, cosmetic: plan.cosmetic, card: null, cardCount: 0 };
    await db.transaction(async (tx) => {
      if (plan.cosmetic) {
        await tx
          .insert(userCosmetics)
          .values({ userId, kind: plan.cosmetic.kind, key: plan.cosmetic.key, acquiredAt: at })
          .onConflictDoNothing();
      }
      // Montants réellement versés (x2 or, x1,5 diamant pour un VIP).
      const paid = await credit(tx, userId, 'chest', claimed.id, { gold: plan.gold, diamond: plan.diamond }, at);
      if (paid) {
        loot.gold = paid.gold;
        loot.diamond = paid.diamond;
      }
    });
    if (plan.card && deps.cards) {
      try {
        const track = await deps.cards.draw();
        if (track) {
          const res = await deps.cards.grant(userId, track, ref);
          loot.card = toCardView(track);
          loot.cardCount = res.count;
          loot.gold += res.duplicateGold;
        }
      } catch (err) {
        deps.log?.error({ err }, 'chest card failed');
        // Catalogue indisponible : le coffre garde ses Disques et son cosmétique.
      }
    }
    await db.update(userChests).set({ loot }).where(eq(userChests.id, claimed.id));
    return { loot, wallet: await readWallet(db, userId), left: await unopened(userId) };
  }

  return { grant, state, unopened, open, rules: CHEST_RULES };
}

export type ChestService = ReturnType<typeof createChestService>;
