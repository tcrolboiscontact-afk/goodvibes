import { describe, expect, it } from 'vitest';
import {
  DECORS,
  DECOR_ART,
  DEFAULT_DECOR,
  FLOOR_SPOTS,
  FLOOR_SPOT_POS,
  FURNITURE,
  LOUNGE_SLOT_IDS,
  TROPHY_SHELF_ORDER,
  TROPHY_SLOTS,
  VIP_TROPHY_SLOTS,
  allTrophies,
  decorArt,
  decorSlots,
  depthScale,
  findAchievement,
  findDecor,
  fitsSpot,
  loungeUpdateSchema,
  trophyOf,
  usableSlots,
} from '../src/index.js';

describe('Ma salle : décors illustrés (03/12/2026)', () => {
  it('chaque décor a ses mesures : 8 cadres au mur, étagère, 4 à 8 places dont left et right', () => {
    for (const d of DECORS) {
      const art = DECOR_ART[d.key];
      expect(art, d.key).toBeDefined();
      expect(Object.keys(art!.frames).sort(), d.key).toEqual([...LOUNGE_SLOT_IDS]);
      for (const [id, q] of Object.entries(art!.frames)) {
        for (const [x, y] of q) {
          expect(x, `${d.key}:${id}`).toBeGreaterThanOrEqual(0);
          expect(x, `${d.key}:${id}`).toBeLessThanOrEqual(100);
          // Au mur, au-dessus du sol (le mur du fond s'arrête à 64 %).
          expect(y, `${d.key}:${id}`).toBeGreaterThan(20);
          expect(y, `${d.key}:${id}`).toBeLessThan(64);
        }
      }
      expect(art!.shelf.x0).toBeLessThan(art!.shelf.x1);
      expect(art!.spots.length, d.key).toBeGreaterThanOrEqual(4);
      expect(art!.spots.length, d.key).toBeLessThanOrEqual(8);
      expect(art!.spots).toContain('left');
      expect(art!.spots).toContain('right');
      for (const s of art!.spots) expect(FLOOR_SPOTS).toContain(s);
    }
  });

  it('plus un décor est prestigieux, plus il a de places au sol', () => {
    const order = ['common', 'rare', 'epic', 'legendary', 'mythic'];
    const sorted = [...DECORS].sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity));
    for (let i = 1; i < sorted.length; i++) {
      expect(decorArt(sorted[i]!.key).spots.length, sorted[i]!.key).toBeGreaterThanOrEqual(decorArt(sorted[i - 1]!.key).spots.length);
    }
  });

  it('un décor gratuit par défaut, 1 à 4 paliers d’animation', () => {
    expect(findDecor(DEFAULT_DECOR)?.starter).toBe(true);
    expect(DECORS.filter((d) => d.starter).map((d) => d.key)).toEqual([DEFAULT_DECOR]);
    for (const d of DECORS) {
      expect([1, 2, 3, 4]).toContain(d.tier);
      expect(d.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(d.fx.length).toBeGreaterThan(0);
    }
  });

  it('décors débloqués par un succès : la récompense existe', () => {
    expect(findAchievement('stage_100')).toBeTruthy();
    expect(findAchievement('online_podiums_25')).toBeTruthy();
  });

  it('emplacements VIP réservés aux VIP, décor inconnu = décor par défaut', () => {
    expect(usableSlots('club', false)).toHaveLength(6);
    expect(usableSlots('club', true)).toHaveLength(8);
    expect(usableSlots('inconnu', false)).toHaveLength(6);
    expect(decorSlots('inconnu')).toEqual(decorSlots(DEFAULT_DECOR));
    expect(decorSlots('club').filter((s) => s.vip).map((s) => s.id)).toEqual(['g', 'h']);
  });

  it('perspective : 1 au premier plan, plus petit au fond', () => {
    expect(depthScale(95)).toBeCloseTo(1);
    expect(depthScale(64)).toBeCloseTo(0.56);
    expect(depthScale(FLOOR_SPOT_POS.s3.y)).toBeLessThan(depthScale(FLOOR_SPOT_POS.left.y));
  });

  it('modification validée : champs connus seulement', () => {
    expect(loungeUpdateSchema.safeParse({ decor: 'club', cards: [{ slot: 'a', trackId: 'x' }], ambientTrackId: null }).success).toBe(true);
    expect(loungeUpdateSchema.safeParse({ owner: 'x' }).success).toBe(false);
    expect(loungeUpdateSchema.safeParse({ cards: [{ slot: 'z', trackId: 'x' }] }).success).toBe(false);
    expect(loungeUpdateSchema.safeParse({ decor: 'Pas Bon' }).success).toBe(false);
  });
});

describe('meubles de Ma salle', () => {
  it('chaque meuble au sol a une hauteur réaliste, place correcte', () => {
    for (const f of FURNITURE) {
      if (f.place === 'floor') {
        expect(f.height, f.key).toBeGreaterThan(0.3);
        expect(f.height, f.key).toBeLessThan(2.2);
      }
      expect(fitsSpot(f, 'sign')).toBe(f.place === 'sign');
      expect(fitsSpot(f, 's5')).toBe(f.place === 'floor');
    }
    expect(FURNITURE.some((f) => f.starter)).toBe(true);
    expect(FURNITURE.filter((f) => f.vip).length).toBeGreaterThanOrEqual(2);
  });

  it('schéma : places connues seulement, null pour vider', () => {
    expect(loungeUpdateSchema.safeParse({ furniture: { left: 'jukebox', s8: 'plant', sign: null } }).success).toBe(true);
    expect(loungeUpdateSchema.safeParse({ furniture: { middle: 'jukebox' } }).success).toBe(false);
    expect(loungeUpdateSchema.safeParse({ furniture: { left: 'Jukebox!' } }).success).toBe(false);
  });
});

describe('étagère à trophées (03/12/2026)', () => {
  it('5 places + 2 VIP aux deux bouts', () => {
    expect(TROPHY_SLOTS).toHaveLength(7);
    expect(VIP_TROPHY_SLOTS).toEqual(['t6', 't7']);
    expect(TROPHY_SHELF_ORDER[0]).toBe('t6');
    expect(TROPHY_SHELF_ORDER[6]).toBe('t7');
  });

  it('chaque succès donne un trophée, métal selon la difficulté', () => {
    const all = allTrophies();
    expect(all.length).toBeGreaterThan(20);
    for (const t of all) expect(['bronze', 'silver', 'gold', 'diamond']).toContain(t.tier);
    expect(trophyOf('first_win')?.shape).toBe('cup');
    expect(trophyOf('inconnu')).toBeNull();
  });

  it('schéma : 7 trophées au plus, places connues', () => {
    expect(loungeUpdateSchema.safeParse({ trophies: [{ slot: 't1', achievement: 'first_win' }] }).success).toBe(true);
    expect(loungeUpdateSchema.safeParse({ trophies: [{ slot: 't9', achievement: 'first_win' }] }).success).toBe(false);
  });
});
