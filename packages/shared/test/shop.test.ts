import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  BANNER_PRESETS,
  DECOR_PRESETS,
  FURNITURE_PRESETS,
  COSMETIC_KINDS,
  DAILY_GAME_CAP,
  EMOTE_KEYS,
  EMOTE_PRESETS,
  FRAME_PRESETS,
  GAME_REWARD,
  PODIUM_PRESETS,
  RARITIES,
  RARITY_PRICE,
  achievementFor,
  allCosmetics,
  capGameReward,
  cosmeticsOf,
  emoteGlyph,
  emoteSendSchema,
  findCosmetic,
  gameReward,
  isBaseEmote,
  isKnownEmote,
  priceOf,
  purchaseBodySchema,
  rewardOf,
  visibleCosmetics,
} from '../src/index.js';

const PRESETS: Record<string, readonly string[]> = {
  banner: BANNER_PRESETS,
  frame: FRAME_PRESETS,
  podium: PODIUM_PRESETS,
  emote: EMOTE_PRESETS,
  decor: DECOR_PRESETS,
  furniture: [...FURNITURE_PRESETS.floor, ...FURNITURE_PRESETS.sign],
};

describe('catalogue de la boutique', () => {
  it('clés uniques par catégorie, courtes, au format attendu', () => {
    for (const kind of COSMETIC_KINDS) {
      const keys = cosmeticsOf(kind).map((c) => c.key);
      expect(new Set(keys).size, kind).toBe(keys.length);
      for (const k of keys) expect(k, `${kind}:${k}`).toMatch(/^[a-z0-9_]{1,40}$/);
    }
  });

  it('chaque cosmétique visuel a un rendu connu, et une image si son rendu en demande une', () => {
    for (const c of allCosmetics()) {
      // Les pièces d'avatar ont leurs propres dessins par couche (test/avatar.test.ts).
      if (!('preset' in c) || c.kind === 'avatar') continue;
      expect(PRESETS[c.kind], `${c.kind}:${c.key}`).toContain(c.preset);
      if (c.preset === 'image') expect(c.asset, c.key).toMatch(/^[a-z0-9_/-]+\.(webp|png|svg|avif)$/);
      if (['gradient', 'ring', 'spin', 'pulse', 'confetti', 'fireworks', 'balloons', 'broadcast', 'cards', 'signal'].includes(c.preset)) {
        expect(c.colors?.length ?? 0, c.key).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('tout cosmétique s’obtient : en boutique, ou par un succès (jamais les deux)', () => {
    for (const c of allCosmetics()) {
      if (c.hidden || c.vip || ('starter' in c && c.starter) || ('chest' in c && c.chest)) {
        // Cachés (créateurs), exclusivités VIP, cadeaux de départ et pièces de coffre : ni en vente, ni récompense de succès.
        expect(priceOf(c), c.key).toBeNull();
        expect(achievementFor(c.kind, c.key), c.key).toBeNull();
        continue;
      }
      const fromAchievement = achievementFor(c.kind, c.key);
      const price = priceOf(c);
      expect(!!fromAchievement !== !!price, `${c.kind}:${c.key}`).toBe(true);
      if (price) expect(price.amount).toBeGreaterThan(0);
    }
    for (const a of ACHIEVEMENTS) expect(rewardOf(a), a.key).not.toBeNull();
  });

  it('prix croissants avec la rareté ; les plus rares en diamants', () => {
    expect(RARITY_PRICE.common.currency).toBe('gold');
    expect(RARITY_PRICE.mythic.currency).toBe('diamond');
    const gold = RARITIES.filter((r) => RARITY_PRICE[r].currency === 'gold').map((r) => RARITY_PRICE[r].amount);
    expect([...gold].sort((a, b) => a - b)).toEqual(gold);
    // Chaque catégorie demandée a au moins un mythique ou un légendaire (animations poussées).
    for (const kind of ['banner', 'frame', 'podium', 'emote'] as const) {
      expect(cosmeticsOf(kind).some((c) => c.rarity === 'mythic' || c.rarity === 'legendary'), kind).toBe(true);
    }
  });

  it('cachés : invisibles sauf pour qui les possède', () => {
    expect(visibleCosmetics('title', new Set()).some((c) => c.key === 'creator')).toBe(false);
    expect(visibleCosmetics('title', new Set(['title:creator'])).some((c) => c.key === 'creator')).toBe(true);
    expect(findCosmetic('nameEffect', 'creator')?.hidden).toBe(true);
  });

  it('recherche tolérante', () => {
    expect(findCosmetic('banner', 'galaxy')?.label).toBe('Galaxie');
    expect(findCosmetic('banner', 'inconnue')).toBeNull();
    expect(findCosmetic('frame', null)).toBeNull();
  });

  it('corps d’achat strict', () => {
    expect(purchaseBodySchema.safeParse({ kind: 'banner', key: 'dusk' }).success).toBe(true);
    expect(purchaseBodySchema.safeParse({ kind: 'banner', key: 'dusk', price: 0 }).success).toBe(false);
    expect(purchaseBodySchema.safeParse({ kind: 'money', key: 'dusk' }).success).toBe(false);
  });
});

describe('emotes de boutique', () => {
  it('ne recouvrent pas les emotes de base, ont un glyphe, passent la validation', () => {
    for (const e of cosmeticsOf('emote')) {
      expect(EMOTE_KEYS as readonly string[]).not.toContain(e.key);
      expect(isBaseEmote(e.key)).toBe(false);
      expect(isKnownEmote(e.key)).toBe(true);
      expect(emoteGlyph(e.key).length).toBeGreaterThan(0);
      expect(emoteSendSchema.safeParse({ emote: e.key }).success).toBe(true);
    }
    expect(emoteSendSchema.safeParse({ emote: 'bombe' }).success).toBe(false);
    expect(isBaseEmote('fire')).toBe(true);
  });
});

describe('gains de Disques', () => {
  it('partie : base, bonnes réponses, podium ; un diamant pour la victoire', () => {
    expect(gameReward({ rank: 1, correctGuesses: 2 })).toEqual({ gold: GAME_REWARD.base + 2 * GAME_REWARD.perCorrectGuess + 30, diamond: 1 });
    expect(gameReward({ rank: 4, correctGuesses: 0 })).toEqual({ gold: GAME_REWARD.base, diamond: 0 });
    expect(gameReward({ rank: 2, correctGuesses: -3 }).gold).toBe(GAME_REWARD.base + 20);
  });

  it('plafond sur 24 h : jamais négatif, jamais au-delà', () => {
    expect(capGameReward({ gold: 50, diamond: 1 }, { gold: 0, diamond: 0 })).toEqual({ gold: 50, diamond: 1 });
    expect(capGameReward({ gold: 50, diamond: 1 }, { gold: DAILY_GAME_CAP.gold - 10, diamond: DAILY_GAME_CAP.diamond })).toEqual({ gold: 10, diamond: 0 });
    expect(capGameReward({ gold: 50, diamond: 1 }, { gold: DAILY_GAME_CAP.gold + 99, diamond: 99 })).toEqual({ gold: 0, diamond: 0 });
  });
});
