import type { Currency, Price, Rarity } from './types.js';

/**
 * Économie des Disques (demande de Tim, 01/12/2026). PROPOSITION : chiffres réglables ici seulement.
 * Le serveur est seul juge : il calcule les gains à partir de ses propres données de partie et
 * débite les achats dans une transaction. Pas d'argent réel.
 */

/** Prix par défaut selon la rareté (un cosmétique peut fixer le sien dans catalog.ts). */
export const RARITY_PRICE: Record<Rarity, Price> = {
  common: { currency: 'gold', amount: 150 },
  rare: { currency: 'gold', amount: 400 },
  epic: { currency: 'gold', amount: 1000 },
  legendary: { currency: 'diamond', amount: 25 },
  mythic: { currency: 'diamond', amount: 60 },
};

/** Gains d'une partie terminée (compte Google uniquement). */
export const GAME_REWARD = {
  base: 20,
  perCorrectGuess: 3,
  /** Bonus selon la place finale. */
  podium: { 1: 30, 2: 20, 3: 10 } as Record<number, number>,
  /** Disques de diamant pour une victoire. */
  winDiamonds: 1,
} as const;

/** Plafonds sur 24 heures glissantes des gains de partie (les succès n'y comptent pas). */
export const DAILY_GAME_CAP: Record<Currency, number> = { gold: 400, diamond: 3 };

/** Récompense d'un succès selon la rareté de son cosmétique. */
export const ACHIEVEMENT_CURRENCY: Record<Rarity, Record<Currency, number>> = {
  common: { gold: 50, diamond: 1 },
  rare: { gold: 100, diamond: 3 },
  epic: { gold: 200, diamond: 8 },
  legendary: { gold: 400, diamond: 20 },
  mythic: { gold: 600, diamond: 40 },
};

export type Amounts = Record<Currency, number>;

export interface GameResultForReward {
  rank: number;
  correctGuesses: number;
}

/** Gains bruts d'une partie (avant plafond journalier). */
export function gameReward(r: GameResultForReward): Amounts {
  const podium = GAME_REWARD.podium[r.rank] ?? 0;
  return {
    gold: GAME_REWARD.base + GAME_REWARD.perCorrectGuess * Math.max(0, r.correctGuesses) + podium,
    diamond: r.rank === 1 ? GAME_REWARD.winDiamonds : 0,
  };
}

/** Applique le plafond : `alreadyEarned` = gains de partie des dernières 24 h. */
export function capGameReward(raw: Amounts, alreadyEarned: Amounts): Amounts {
  return {
    gold: Math.max(0, Math.min(raw.gold, DAILY_GAME_CAP.gold - alreadyEarned.gold)),
    diamond: Math.max(0, Math.min(raw.diamond, DAILY_GAME_CAP.diamond - alreadyEarned.diamond)),
  };
}

export function formatAmount(n: number): string {
  return n.toLocaleString('fr-FR');
}
