/**
 * Types communs des cosmétiques (demande de Tim, 01/12/2026).
 * Rareté, catégories et prix : choix réversibles (voir docs/DECISIONS.md et docs/COSMETIQUES.md).
 */

export const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic'] as const;
export type Rarity = (typeof RARITIES)[number];

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Commun',
  rare: 'Rare',
  epic: 'Épique',
  legendary: 'Légendaire',
  mythic: 'Mythique',
};

/** Catégories de cosmétiques. Les titres et effets de pseudo existaient avant la boutique. */
/** decor : décor de « Ma salle » (02/12/2026), installé depuis la page Ma salle (pas « équipé »). */
/** avatar : pièce d'avatar (02/12/2026), choisie dans l'éditeur d'avatar. */
/** furniture : meuble ou enseigne de « Ma salle » (02/12/2026, étape 4). */
export const COSMETIC_KINDS = ['title', 'nameEffect', 'banner', 'frame', 'podium', 'emote', 'decor', 'avatar', 'furniture'] as const;
export type CosmeticKind = (typeof COSMETIC_KINDS)[number];

export const KIND_LABEL: Record<CosmeticKind, { one: string; many: string }> = {
  title: { one: 'Titre', many: 'Titres' },
  nameEffect: { one: 'Effet de pseudo', many: 'Effets de pseudo' },
  banner: { one: 'Bannière', many: 'Bannières' },
  frame: { one: 'Contour', many: 'Contours' },
  podium: { one: 'Animation de podium', many: 'Podiums' },
  emote: { one: 'Emote', many: 'Emotes' },
  decor: { one: 'Décor de salle', many: 'Décors' },
  avatar: { one: 'Pièce d’avatar', many: 'Avatar' },
  furniture: { one: 'Meuble de salle', many: 'Meubles' },
};

/** Catégories qu'on équipe (une seule à la fois). Les emotes possédées sont toutes disponibles en partie. */
export const EQUIPPABLE_KINDS = ['title', 'nameEffect', 'banner', 'frame', 'podium'] as const;
export type EquippableKind = (typeof EQUIPPABLE_KINDS)[number];

export const CURRENCIES = ['gold', 'diamond'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_LABEL: Record<Currency, { one: string; many: string }> = {
  gold: { one: 'Disque doré', many: 'Disques dorés' },
  diamond: { one: 'Disque de diamant', many: 'Disques de diamant' },
};

export interface Price {
  currency: Currency;
  amount: number;
}

/** Identifiant unique d'un cosmétique toutes catégories confondues : « banner:aurora ». */
export const cosmeticId = (kind: CosmeticKind, key: string) => `${kind}:${key}`;
