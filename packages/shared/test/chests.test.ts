import { describe, expect, it } from 'vitest';
import {
  CHEST_RULES,
  RARITIES,
  achievementFor,
  allCosmetics,
  chestOnly,
  isLootable,
  lootableCosmetics,
  planLoot,
  priceOf,
  type Rarity,
} from '../src/index.js';

const rand = (n: number) => Math.floor(Math.random() * n);

describe('coffres : contenu (02/12/2026)', () => {
  it('jamais d’exclusivité VIP, d’offert à tous, de caché ni de récompense de succès', () => {
    for (const c of lootableCosmetics()) {
      expect(c.vip).toBeFalsy();
      expect(c.hidden).toBeFalsy();
      expect('starter' in c && c.starter).toBeFalsy();
      expect(achievementFor(c.kind, c.key)).toBeFalsy();
    }
    // Tout ce qui s'achète en boutique peut sortir d'un coffre.
    for (const c of allCosmetics()) if (priceOf(c)) expect(isLootable(c)).toBe(true);
  });

  it('pièces « coffre seulement » : sans prix, mais dans les coffres', () => {
    const only = allCosmetics().filter(chestOnly);
    expect(only.length).toBeGreaterThanOrEqual(4);
    for (const c of only) {
      expect(priceOf(c)).toBeNull();
      expect(isLootable(c)).toBe(true);
    }
  });

  it('Disques dorés toujours, dans les bornes ; cosmétique non possédé ou diamants', () => {
    for (let i = 0; i < 2000; i++) {
      const owned = new Set(lootableCosmetics().slice(0, 10).map((c) => `${c.kind}:${c.key}`));
      const p = planLoot(rand, owned);
      expect(p.gold).toBeGreaterThanOrEqual(CHEST_RULES.gold.min);
      expect(p.gold).toBeLessThanOrEqual(CHEST_RULES.gold.max);
      expect(p.gold % CHEST_RULES.gold.step).toBe(0);
      if (p.cosmetic) {
        expect(p.diamond).toBe(0);
        expect(owned.has(`${p.cosmetic.kind}:${p.cosmetic.key}`)).toBe(false);
      } else {
        expect(p.diamond).toBeGreaterThanOrEqual(CHEST_RULES.diamond.min);
        expect(p.diamond).toBeLessThanOrEqual(CHEST_RULES.diamond.max);
      }
    }
  });

  it('tout possédé : le cosmétique devient des Disques dorés', () => {
    const owned = new Set(lootableCosmetics().map((c) => `${c.kind}:${c.key}`));
    const p = planLoot(() => 0, owned);
    expect(p.cosmetic).toBeNull();
    expect(p.gold).toBe(CHEST_RULES.gold.min + CHEST_RULES.allOwnedGold);
  });

  it('simulation de 20 000 coffres : chances conformes aux valeurs annoncées', () => {
    const N = 20_000;
    const byRarity: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, legendary: 0, mythic: 0 };
    let cosmetics = 0;
    let cards = 0;
    for (let i = 0; i < N; i++) {
      const p = planLoot(rand, new Set());
      if (p.cosmetic) {
        cosmetics++;
        const c = allCosmetics().find((x) => x.kind === p.cosmetic!.kind && x.key === p.cosmetic!.key)!;
        byRarity[c.rarity]++;
      }
      if (p.card) cards++;
    }
    expect(cosmetics / N).toBeCloseTo(CHEST_RULES.cosmeticPct / 100, 1);
    expect(cards / N).toBeCloseTo(CHEST_RULES.cardPct / 100, 1);
    for (const r of RARITIES) expect(byRarity[r] / cosmetics).toBeCloseTo(CHEST_RULES.rarityWeights[r] / 100, 1);
  });
});
