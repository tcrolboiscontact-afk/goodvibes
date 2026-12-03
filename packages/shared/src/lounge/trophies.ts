import { ACHIEVEMENTS, findAchievement, rewardOf, type AchievementDef } from '../achievements.js';

/**
 * Étagère à trophées de « Ma salle » (demande de Tim, 03/12/2026) : le joueur expose 5 succès
 * obtenus, 7 pour un VIP. Chaque succès devient un trophée : une forme selon son thème, un métal
 * selon sa difficulté (rareté de sa récompense). Le nom du succès est écrit par le jeu.
 * Formes et paliers : PROPOSITION (question 47).
 */

export const TROPHY_SLOTS = ['t1', 't2', 't3', 't4', 't5', 't6', 't7'] as const;
export type TrophySlot = (typeof TROPHY_SLOTS)[number];
export const VIP_TROPHY_SLOTS: readonly TrophySlot[] = ['t6', 't7'];
/** Ordre sur l'étagère, de gauche à droite : les places VIP aux deux bouts. */
export const TROPHY_SHELF_ORDER: readonly TrophySlot[] = ['t6', 't1', 't2', 't3', 't4', 't5', 't7'];

export const TROPHY_SHAPES = ['cup', 'medal', 'mic', 'vinyl', 'star', 'note', 'headphones', 'cards', 'crown'] as const;
export type TrophyShape = (typeof TROPHY_SHAPES)[number];

export const TROPHY_TIERS = ['bronze', 'silver', 'gold', 'diamond'] as const;
export type TrophyTier = (typeof TROPHY_TIERS)[number];
export const TROPHY_TIER_LABEL: Record<TrophyTier, string> = { bronze: 'Bronze', silver: 'Argent', gold: 'Or', diamond: 'Diamant' };

/** Forme de chaque succès (par défaut : la coupe). */
const SHAPE_OF: Record<string, TrophyShape> = {};
const shape = (s: TrophyShape, keys: string) => keys.split(' ').forEach((k) => (SHAPE_OF[k] = s));
shape('cup', 'first_win wins_10 wins_25 malicious_win online_win online_wins_10');
shape('medal', 'podiums_3 podiums_10 online_podiums_10 online_podiums_25 award_detective award_camouflage award_ear award_popular award_collector grand_slam');
shape('mic', 'host_5 host_20 big_party huge_party');
shape('star', 'streak_3 streak_5 flawless online_streak_3 online_perfect correct_25 correct_100');
shape('note', 'first_game games_10 games_50 games_100 stage_100');
shape('headphones', 'online_first online_games_10 online_games_50 online_games_200');
shape('vinyl', 'songs_100 artists_25 artists_50 artists_300 ghost_song');
shape('cards', 'cards_10 cards_100 cards_500 cards_1500 collection_1 collections_10 duplicates_25 copies_5 all_rarities card_tube cards_classique_5');
shape('crown', 'card_legende cards_legende_10');

export interface TrophyDef {
  achievement: string;
  name: string;
  description: string;
  shape: TrophyShape;
  tier: TrophyTier;
}

const TIER_OF_RARITY = { common: 'bronze', rare: 'silver', epic: 'gold', legendary: 'diamond', mythic: 'diamond' } as const;

function toTrophy(def: AchievementDef): TrophyDef {
  const reward = rewardOf(def);
  return {
    achievement: def.key,
    name: def.name,
    description: def.description,
    shape: SHAPE_OF[def.key] ?? 'cup',
    tier: reward ? TIER_OF_RARITY[reward.rarity] : 'bronze',
  };
}

export function trophyOf(achievementKey: string): TrophyDef | null {
  const def = findAchievement(achievementKey);
  return def ? toTrophy(def) : null;
}

/** Tous les trophées possibles (calculés à la demande : évite un cycle d'import au chargement). */
export function allTrophies(): TrophyDef[] {
  return ACHIEVEMENTS.map(toTrophy);
}

export interface LoungeTrophy extends TrophyDef {
  slot: TrophySlot;
}
