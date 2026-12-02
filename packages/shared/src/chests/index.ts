import { achievementFor } from '../achievements.js';
import type { CardView } from '../online/dto.js';
import type { RandomInt } from '../random.js';
import { allCosmetics, type AnyCosmetic, type Wallet } from '../shop/index.js';
import { RARITIES, type CosmeticKind, type Rarity } from '../shop/types.js';

/**
 * Coffres (demande de Tim, 02/12/2026) : gagnés en remportant une partie en ligne, toute petite
 * chance quand on joue seul. Jamais vendus (ni Disques ni argent réel). Le tirage se fait sur le
 * serveur, à l'ouverture. Valeurs : PROPOSITION (docs/MA_SALLE.md, question 43).
 */
export const CHEST_SOURCES = ['online_win', 'online_solo'] as const;
export type ChestSource = (typeof CHEST_SOURCES)[number];

export const CHEST_SOURCE_LABEL: Record<ChestSource, string> = {
  online_win: 'Victoire en ligne',
  online_solo: 'Partie en solo',
};

export const CHEST_RULES = {
  /** Chance d'un coffre en partie en ligne jouée seul, pour mille (2 %). */
  soloChancePerMille: 20,
  /** Bonnes réponses nécessaires pour gagner un coffre (évite les parties laissées tourner). */
  minCorrect: 1,
  /** Disques dorés, toujours : de 60 à 150 par pas de 10. */
  gold: { min: 60, max: 150, step: 10 },
  /** Chance d'un cosmétique, en % ; sinon des Disques de diamant. */
  cosmeticPct: 70,
  diamond: { min: 3, max: 8 },
  /** Chance d'une carte du mode en ligne en plus, en %. */
  cardPct: 25,
  /** Tout possédé : le cosmétique devient des Disques dorés. */
  allOwnedGold: 300,
  /** Poids des raretés du cosmétique (sur 100). */
  rarityWeights: { common: 45, rare: 32, epic: 16, legendary: 6, mythic: 1 } satisfies Record<Rarity, number>,
} as const;

/**
 * Ce qu'un coffre peut contenir : tout cosmétique de la boutique et les pièces « coffre seulement »,
 * sauf les offerts à tous, les exclusivités VIP, les cachés et les récompenses de succès.
 */
export function isLootable(c: AnyCosmetic): boolean {
  if (c.hidden || c.vip || ('starter' in c && c.starter) || achievementFor(c.kind, c.key)) return false;
  return ('chest' in c && !!c.chest) || c.forSale !== false;
}

export function lootableCosmetics(): AnyCosmetic[] {
  return allCosmetics().filter(isLootable);
}

/** Cosmétique « coffre seulement » ? */
export const chestOnly = (c: AnyCosmetic) => 'chest' in c && !!c.chest;

export interface LootPlan {
  gold: number;
  diamond: number;
  cosmetic: { kind: CosmeticKind; key: string } | null;
  card: boolean;
}

/** Tirage du contenu d'un coffre (aléa injecté : tests). `owned` : « kind:key » déjà possédés. */
export function planLoot(randomInt: RandomInt, owned: ReadonlySet<string>): LootPlan {
  const R = CHEST_RULES;
  let gold = R.gold.min + R.gold.step * randomInt((R.gold.max - R.gold.min) / R.gold.step + 1);
  let diamond = 0;
  let cosmetic: LootPlan['cosmetic'] = null;
  if (randomInt(100) < R.cosmeticPct) {
    const candidates = lootableCosmetics().filter((c) => !owned.has(`${c.kind}:${c.key}`));
    const rarities = RARITIES.filter((r) => candidates.some((c) => c.rarity === r));
    if (rarities.length === 0) gold += R.allOwnedGold;
    else {
      const total = rarities.reduce((s, r) => s + R.rarityWeights[r], 0);
      let roll = randomInt(total);
      let rarity = rarities[rarities.length - 1]!;
      for (const r of rarities) {
        if (roll < R.rarityWeights[r]) {
          rarity = r;
          break;
        }
        roll -= R.rarityWeights[r];
      }
      const pool = candidates.filter((c) => c.rarity === rarity);
      const pick = pool[randomInt(pool.length)]!;
      cosmetic = { kind: pick.kind, key: pick.key };
    }
  } else {
    diamond = R.diamond.min + randomInt(R.diamond.max - R.diamond.min + 1);
  }
  const card = randomInt(100) < R.cardPct;
  return { gold, diamond, cosmetic, card };
}

/** Contenu révélé à l'ouverture (montants réellement versés : x2 or, x1,5 diamant pour un VIP). */
export interface ChestLoot {
  gold: number;
  diamond: number;
  cosmetic: { kind: CosmeticKind; key: string } | null;
  card: CardView | null;
  /** Carte déjà possédée : exemplaire en plus et Disques dorés du doublon (déjà comptés dans gold). */
  cardCount: number;
}

export interface ChestView {
  id: string;
  source: ChestSource;
  earnedAt: string;
}

export interface OpenedChest extends ChestView {
  openedAt: string;
  loot: ChestLoot;
}

/** Réponse de GET /api/account/chests. */
export interface ChestsState {
  chests: ChestView[];
  /** Dix derniers coffres ouverts. */
  opened: OpenedChest[];
}

/** Réponse de POST /api/account/chests/:id/open. */
export interface ChestOpenResult {
  loot: ChestLoot;
  wallet: Wallet;
  left: number;
}
