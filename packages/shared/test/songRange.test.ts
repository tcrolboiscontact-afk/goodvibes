import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOM_SETTINGS,
  allocateSongCounts,
  parseStoredSettings,
  roomSettingsPatchSchema,
  roomSettingsSchema,
  usesSongRange,
  type RoomSettings,
} from '../src/index.js';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const settings = (patch: Partial<RoomSettings>): RoomSettings => ({ ...DEFAULT_ROOM_SETTINGS, ...patch });

describe('Malicieux : nombre de musiques aléatoire entre un minimum et un maximum', () => {
  it('valeurs par défaut : mode d’origine (+1 pour un tiers), plage 2–4 prête', () => {
    expect(DEFAULT_ROOM_SETTINGS).toMatchObject({ maliciousCount: 'BONUS', minSongsPerPlayer: 2, maxSongsPerPlayer: 4 });
    // Une ROOM créée avant cette évolution reçoit les valeurs par défaut.
    expect(parseStoredSettings({ songsPerPlayer: 5, malicious: true })).toMatchObject({
      songsPerPlayer: 5,
      maliciousCount: 'BONUS',
      minSongsPerPlayer: 2,
      maxSongsPerPlayer: 4,
    });
  });

  it('min ≤ max obligatoire ; min = max autorisé ; bornes 1..30', () => {
    expect(roomSettingsSchema.safeParse(settings({ minSongsPerPlayer: 4, maxSongsPerPlayer: 2 })).success).toBe(false);
    expect(roomSettingsSchema.safeParse(settings({ minSongsPerPlayer: 3, maxSongsPerPlayer: 3 })).success).toBe(true);
    expect(roomSettingsSchema.safeParse(settings({ minSongsPerPlayer: 0 })).success).toBe(false);
    expect(roomSettingsSchema.safeParse(settings({ maxSongsPerPlayer: 31 })).success).toBe(false);
    expect(roomSettingsPatchSchema.safeParse({ maliciousCount: 'AUTRE' }).success).toBe(false);
    // Un réglage stocké incohérent retombe sur les valeurs par défaut.
    expect(parseStoredSettings({ minSongsPerPlayer: 5, maxSongsPerPlayer: 2 })).toEqual(DEFAULT_ROOM_SETTINGS);
  });

  it('la plage ne s’applique que si le mode Malicieux est activé', () => {
    expect(usesSongRange(settings({ malicious: false, maliciousCount: 'RANGE' }))).toBe(false);
    expect(usesSongRange(settings({ malicious: true, maliciousCount: 'BONUS' }))).toBe(false);
    expect(usesSongRange(settings({ malicious: true, maliciousCount: 'RANGE' }))).toBe(true);
    const r = allocateSongCounts(ids(4), settings({ songsPerPlayer: 3, maliciousCount: 'RANGE' }), () => 0);
    expect([...r.values()]).toEqual(Array(4).fill({ requiredSongCount: 3, bonus: false }));
  });

  it('mode BONUS inchangé : floor(N/3) joueurs ont une musique de plus', () => {
    const r = allocateSongCounts(ids(6), settings({ malicious: true, songsPerPlayer: 2 }), () => 0);
    const counts = [...r.values()];
    expect(counts.filter((a) => a.bonus)).toHaveLength(2);
    for (const a of counts) expect(a.requiredSongCount).toBe(a.bonus ? 3 : 2);
  });

  it('mode RANGE : chaque joueur reçoit un nombre dans [min, max], tiré indépendamment', () => {
    let i = 0;
    const cyclic = (max: number) => i++ % max;
    const r = allocateSongCounts(ids(5), settings({ malicious: true, maliciousCount: 'RANGE', minSongsPerPlayer: 2, maxSongsPerPlayer: 4 }), cyclic);
    expect([...r.values()].map((a) => a.requiredSongCount)).toEqual([2, 3, 4, 2, 3]);
    expect([...r.values()].every((a) => !a.bonus)).toBe(true);
  });

  it('propriété : toujours dans les bornes, quel que soit l’aléa', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 0, max: 29 }),
        fc.integer({ min: 1, max: 20 }),
        fc.infiniteStream(fc.nat()),
        (min, extra, n, stream) => {
          const max = Math.min(30, min + extra);
          const it = stream[Symbol.iterator]();
          const rand = (m: number) => (it.next().value as number) % m;
          const r = allocateSongCounts(ids(n), settings({ malicious: true, maliciousCount: 'RANGE', minSongsPerPlayer: min, maxSongsPerPlayer: max }), rand);
          expect(r.size).toBe(n);
          for (const a of r.values()) {
            expect(a.requiredSongCount).toBeGreaterThanOrEqual(min);
            expect(a.requiredSongCount).toBeLessThanOrEqual(max);
          }
        },
      ),
    );
  });
});
