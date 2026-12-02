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
  /**
   * Part du catalogue (en %) dans cette rareté, des morceaux les moins populaires sur Deezer
   * (Face B) aux plus populaires (Légende). Calculée sur tout le catalogue : la répartition reste
   * juste même si Deezer note tous les tubes très haut.
   */
  share: number;
  /**
   * Poids de tirage d'un morceau de cette rareté (hors cartes garanties). Le tirage choisit
   * d'abord la rareté selon ces poids, puis un morceau au hasard dedans.
   */
  drawWeight: number;
  /** Disques d'or gagnés pour un doublon. */
  duplicateGold: number;
  /** Couleur d'accent de la carte. */
  color: string;
}

export const CARD_RARITY_DEFS: Record<CardRarity, CardRarityDef> = {
  faceb: { key: 'faceb', label: 'Face B', share: 35, drawWeight: 34, duplicateGold: 2, color: '#a3acb9' },
  single: { key: 'single', label: 'Single', share: 27, drawWeight: 27, duplicateGold: 3, color: '#22d3ee' },
  hit: { key: 'hit', label: 'Hit', share: 18, drawWeight: 19, duplicateGold: 5, color: '#a78bfa' },
  tube: { key: 'tube', label: 'Tube', share: 11, drawWeight: 11, duplicateGold: 8, color: '#f472b6' },
  classique: { key: 'classique', label: 'Classique', share: 6, drawWeight: 6, duplicateGold: 12, color: '#fbbf24' },
  legende: { key: 'legende', label: 'Légende', share: 3, drawWeight: 3, duplicateGold: 20, color: '#ff4d6d' },
};

/**
 * Cartes garanties dans chaque partie (demande de Tim, 02/12/2026) : au moins une carte Tube ou
 * plus (rareté tirée selon ces poids, dégressifs), et au moins deux cartes entre Single et Hit.
 */
export const GUARANTEED_HIGH_WEIGHTS: Partial<Record<CardRarity, number>> = { tube: 70, classique: 22, legende: 8 };
export const GUARANTEED_MID: { rarities: readonly CardRarity[]; count: number } = { rarities: ['single', 'hit'], count: 2 };

export const cardRarityRank = (r: CardRarity) => CARD_RARITIES.indexOf(r);

export function isCardRarity(v: unknown): v is CardRarity {
  return typeof v === 'string' && (CARD_RARITIES as readonly string[]).includes(v);
}

/**
 * Rareté de chaque morceau selon sa place dans le classement de popularité Deezer du catalogue.
 * `ranks` : rang Deezer par morceau (null ou ≤ 0 : inconnu ou introuvable → Face B).
 */
export function raritiesByPopularity(ranks: ReadonlyMap<string, number | null>): Map<string, CardRarity> {
  const out = new Map<string, CardRarity>();
  const known = [...ranks].filter((e): e is [string, number] => e[1] != null && e[1] > 0).sort((a, b) => b[1] - a[1]);
  for (const [id, r] of ranks) if (r == null || r <= 0) out.set(id, 'faceb');
  const total = ranks.size;
  let index = 0;
  // Des plus populaires aux moins populaires : Légende d'abord.
  for (const rarity of [...CARD_RARITIES].reverse()) {
    if (rarity === 'faceb') break;
    const quota = Math.round((CARD_RARITY_DEFS[rarity].share / 100) * total);
    for (let i = 0; i < quota && index < known.length; i++, index++) out.set(known[index]![0], rarity);
  }
  for (; index < known.length; index++) out.set(known[index]![0], 'faceb');
  return out;
}

/** Popularité affichée (0 à 5 barres) selon le rang Deezer. */
export function popularityBars(rank: number | null | undefined): number {
  if (!rank || rank <= 0) return 0;
  return Math.max(1, Math.min(5, Math.ceil(((rank - 100_000) / 900_000) * 5)));
}

/**
 * Bonus pour avoir reconnu l'artiste (demande de Tim, 02/12/2026) : 2 à 15 Disques d'or selon sa
 * notoriété (fans Deezer). PROPOSITION : plus l'artiste est confidentiel, plus le bonus est gros.
 */
export function artistBonusGold(fans: number | null | undefined): number {
  if (fans == null || fans <= 0) return 6;
  const lo = Math.log10(20_000);
  const hi = Math.log10(15_000_000);
  const t = Math.min(1, Math.max(0, (Math.log10(fans) - lo) / (hi - lo)));
  return Math.round(15 - t * 13);
}
