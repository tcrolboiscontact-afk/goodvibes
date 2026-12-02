import { z } from 'zod';
import {
  NAME_EFFECTS,
  TITLES,
  achievementFor,
  type EquippedCosmetics,
  type NameEffectCosmetic,
  type TitleCosmetic,
} from '../achievements.js';
import { BANNERS, FRAMES, PODIUMS, SHOP_EMOTES, type VisualCosmetic } from './catalog.js';
import { RARITY_PRICE } from './economy.js';
import { DECORS, type DecorCosmetic } from '../lounge/decors.js';
import { AVATAR_ITEMS, type AvatarCosmetic } from '../avatar/catalog.js';
import { FURNITURE, type FurnitureCosmetic } from '../lounge/furniture.js';
import { COSMETIC_KINDS, RARITIES, type CosmeticKind, type Currency, type Price, type Rarity } from './types.js';

export * from './types.js';
export * from './catalog.js';
export * from './economy.js';

/**
 * Boutique de cosmétiques (demande de Tim, 01/12/2026). Le catalogue est statique et partagé :
 * le client l'affiche, le serveur le revalide à chaque achat ou équipement.
 */

export type AnyCosmetic = TitleCosmetic | NameEffectCosmetic | VisualCosmetic | DecorCosmetic | AvatarCosmetic | FurnitureCosmetic;

/** Tous les cosmétiques d'une catégorie, du moins rare au plus rare (ordre stable du catalogue sinon). */
export function cosmeticsOf(kind: CosmeticKind): readonly AnyCosmetic[] {
  const list: readonly AnyCosmetic[] =
    kind === 'title'
      ? TITLES
      : kind === 'nameEffect'
        ? NAME_EFFECTS
        : kind === 'banner'
          ? BANNERS
          : kind === 'frame'
            ? FRAMES
            : kind === 'podium'
              ? PODIUMS
              : kind === 'decor'
                ? DECORS
                : kind === 'avatar'
                  ? AVATAR_ITEMS
                  : kind === 'furniture'
                    ? FURNITURE
                    : SHOP_EMOTES;
  return [...list].sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity));
}

/** Ce qu'un joueur voit dans la boutique : tout, sauf les cosmétiques cachés qu'il ne possède pas. */
export function visibleCosmetics(kind: CosmeticKind, owned: ReadonlySet<string>): AnyCosmetic[] {
  return cosmeticsOf(kind).filter((c) => !c.hidden || owned.has(`${c.kind}:${c.key}`));
}

/** Cosmétiques réservés aux VIP (« kind:key »). */
export function vipCosmeticIds(): string[] {
  return COSMETIC_KINDS.flatMap((k) => cosmeticsOf(k).filter((c) => c.vip).map((c) => `${c.kind}:${c.key}`));
}

/** Cosmétiques offerts à tous les comptes (« kind:key »). */
export function starterCosmeticIds(): string[] {
  return COSMETIC_KINDS.flatMap((k) => cosmeticsOf(k).filter((c) => 'starter' in c && c.starter).map((c) => `${c.kind}:${c.key}`));
}

export function allCosmetics(): AnyCosmetic[] {
  return COSMETIC_KINDS.flatMap((k) => cosmeticsOf(k));
}

export function findCosmetic(kind: CosmeticKind, key: string | null | undefined): AnyCosmetic | null {
  if (!key) return null;
  return cosmeticsOf(kind).find((c) => c.key === key) ?? null;
}

export function findBanner(key: string | null | undefined) {
  return (key && BANNERS.find((b) => b.key === key)) || null;
}
export function findFrame(key: string | null | undefined) {
  return (key && FRAMES.find((b) => b.key === key)) || null;
}
export function findPodium(key: string | null | undefined) {
  return (key && PODIUMS.find((b) => b.key === key)) || null;
}
export function findShopEmote(key: string | null | undefined) {
  return (key && SHOP_EMOTES.find((b) => b.key === key)) || null;
}

/**
 * Prix en boutique, ou null si le cosmétique ne s'achète pas : récompense de succès, ou marqué
 * `forSale: false` (exclusivité).
 */
export function priceOf(c: AnyCosmetic): Price | null {
  if (c.hidden || c.vip || ('starter' in c && c.starter) || achievementFor(c.kind, c.key)) return null;
  if (c.forSale === false || ('chest' in c && c.chest)) return null;
  if ('price' in c && c.price) return c.price;
  return RARITY_PRICE[c.rarity];
}

/** Rang de rareté (0 = commun) : sert à limiter les animations lourdes. */
export const rarityRank = (r: Rarity) => RARITIES.indexOf(r);

export interface Wallet {
  gold: number;
  diamond: number;
}

/** Réponse de GET /api/account/shop. */
export interface ShopState {
  wallet: Wallet;
  /** Cosmétiques possédés (« kind:key »), achetés ou débloqués par un succès. */
  owned: string[];
  equipped: EquippedCosmetics;
  /** Gains de partie des dernières 24 h, et plafonds. */
  daily: { earned: Record<Currency, number>; cap: Record<Currency, number> };
}

export const purchaseBodySchema = z
  .object({
    kind: z.enum(COSMETIC_KINDS),
    key: z.string().min(1).max(40),
  })
  .strict();
export type PurchaseBody = z.infer<typeof purchaseBodySchema>;

/** Réponse d'un achat réussi. */
export interface PurchaseResult {
  wallet: Wallet;
  owned: string[];
}
