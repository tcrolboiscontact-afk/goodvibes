import { randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  COSMETICS,
  DEFAULT_ROOM_SETTINGS,
  compositionBodySchema,
  cosmeticGlyph,
  maliciousDrawCount,
  parseStoredSettings,
  sample,
  shuffle,
  sniffImageType,
} from '../src/index.js';

describe('mode Malicieux : floor(N / 3)', () => {
  it.each([
    [3, 1],
    [4, 1],
    [5, 1],
    [6, 2],
    [8, 2],
    [9, 3],
    [12, 4],
    [15, 5],
  ])('%i joueurs → %i', (n, expected) => {
    expect(maliciousDrawCount(n)).toBe(expected);
  });
});

describe('aléa', () => {
  it('shuffle conserve les éléments', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    expect([...shuffle(items, randomInt)].sort((a, b) => a - b)).toEqual(items);
  });

  it('sample tire des éléments distincts', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    for (let i = 0; i < 100; i++) {
      const s = sample(items, 2, randomInt);
      expect(new Set(s).size).toBe(2);
    }
    expect(sample(items, 10, randomInt)).toHaveLength(6);
    expect(sample(items, 0, randomInt)).toEqual([]);
  });
});

describe('réglages', () => {
  it('complète un JSON stocké incomplet ou invalide', () => {
    expect(parseStoredSettings({})).toEqual(DEFAULT_ROOM_SETTINGS);
    expect(parseStoredSettings({ songsPerPlayer: 5 }).songsPerPlayer).toBe(5);
    expect(parseStoredSettings({ songsPerPlayer: -1 })).toEqual(DEFAULT_ROOM_SETTINGS);
    expect(parseStoredSettings(null)).toEqual(DEFAULT_ROOM_SETTINGS);
  });
});

describe('photo', () => {
  it('détecte le type réel', () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffImageType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(sniffImageType(new TextEncoder().encode('<svg></svg>'))).toBeNull();
    expect(sniffImageType(new Uint8Array([]))).toBeNull();
  });
});

describe('accessoires', () => {
  it('bibliothèque de 30 à 50 accessoires, clés uniques, glyphes non vides', () => {
    expect(COSMETICS.length).toBeGreaterThanOrEqual(30);
    expect(COSMETICS.length).toBeLessThanOrEqual(50);
    expect(new Set(COSMETICS.map((c) => c.key)).size).toBe(COSMETICS.length);
    for (const c of COSMETICS) expect(cosmeticGlyph(c.key).length).toBeGreaterThan(0);
  });

  it('valide la composition', () => {
    const item = { key: 'crown', x: 0.5, y: 0.2, scale: 1, rotation: 10 };
    expect(compositionBodySchema.safeParse({ items: [item] }).success).toBe(true);
    expect(compositionBodySchema.safeParse({ items: [{ ...item, x: 2 }] }).success).toBe(false);
    expect(compositionBodySchema.safeParse({ items: Array(9).fill(item) }).success).toBe(false);
  });
});
