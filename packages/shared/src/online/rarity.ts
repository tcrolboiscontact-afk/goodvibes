/**
 * Raretés des cartes du mode en ligne (demande de Tim, 02/12/2026) : basées sur la popularité
 * Deezer (champ `rank`, de 0 à 1 000 000), avec des noms tirés de l'univers de la musique.
 * PROPOSITION : noms, seuils, poids de tirage et gains de doublon réglables ici seulement.
 * Du plus courant au plus prestigieux. Les clés sont stockées en base : ne jamais les renommer.
 */
export const CARD_RARITIES = ['faceb', 'single', 'hit', 'tube', 'classique', 'legende'] as const;
export type CardRarity = (typeof CARD_RARITIES)[number];

export interface CardRarityDef {
  key: CardRarity;
  label: string;
  /** Rang Deezer minimal (inclus). La plus haute rareté atteinte l'emporte. */
  minDeezerRank: number;
  /**
   * Poids de tirage d'un morceau de cette rareté. Le tirage choisit d'abord la rareté selon ces
   * poids, puis un morceau au hasard dedans : les cartes prestigieuses restent rares même si le
   * catalogue contient surtout des tubes.
   */
  drawWeight: number;
  /** Disques d'or gagnés pour un doublon. */
  duplicateGold: number;
  /** Couleur d'accent de la carte. */
  color: string;
}

export const CARD_RARITY_DEFS: Record<CardRarity, CardRarityDef> = {
  faceb: { key: 'faceb', label: 'Face B', minDeezerRank: 0, drawWeight: 34, duplicateGold: 2, color: '#94a3b8' },
  single: { key: 'single', label: 'Single', minDeezerRank: 450_000, drawWeight: 27, duplicateGold: 3, color: '#22d3ee' },
  hit: { key: 'hit', label: 'Hit', minDeezerRank: 650_000, drawWeight: 19, duplicateGold: 5, color: '#a78bfa' },
  tube: { key: 'tube', label: 'Tube', minDeezerRank: 780_000, drawWeight: 11, duplicateGold: 8, color: '#f472b6' },
  classique: { key: 'classique', label: 'Classique', minDeezerRank: 870_000, drawWeight: 6, duplicateGold: 12, color: '#fbbf24' },
  legende: { key: 'legende', label: 'Légende', minDeezerRank: 940_000, drawWeight: 3, duplicateGold: 20, color: '#ff4d6d' },
};

export const cardRarityRank = (r: CardRarity) => CARD_RARITIES.indexOf(r);

export function isCardRarity(v: unknown): v is CardRarity {
  return typeof v === 'string' && (CARD_RARITIES as readonly string[]).includes(v);
}

/** Rareté d'un morceau selon son rang Deezer (inconnu : Face B). */
export function rarityFromDeezerRank(rank: number | null | undefined): CardRarity {
  if (rank == null || !Number.isFinite(rank)) return 'faceb';
  let out: CardRarity = 'faceb';
  for (const r of CARD_RARITIES) if (rank >= CARD_RARITY_DEFS[r].minDeezerRank) out = r;
  return out;
}
