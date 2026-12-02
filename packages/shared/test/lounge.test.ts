import { describe, expect, it } from 'vitest';
import { DECORS, DECOR_LAYOUTS, DECOR_PRESETS, DEFAULT_DECOR, LOUNGE_SLOT_IDS, findDecor, loungeUpdateSchema, usableSlots } from '../src/index.js';

describe('Ma salle : décors et emplacements', () => {
  it('chaque rendu a les mêmes emplacements (les cartes suivent quand on change de décor), dans la scène', () => {
    for (const preset of DECOR_PRESETS) {
      const slots = DECOR_LAYOUTS[preset].slots;
      expect(slots.map((s) => s.id), preset).toEqual([...LOUNGE_SLOT_IDS]);
      expect(slots.filter((s) => s.vip).map((s) => s.id), preset).toEqual(['g', 'h']);
      for (const s of slots) {
        // Carré de largeur w (en % de la largeur) dans une scène 16:9 : hauteur = w * 16 / 9.
        const halfW = s.w / 2;
        const halfH = (s.w * 16) / 9 / 2;
        expect(s.x - halfW, `${preset}:${s.id}`).toBeGreaterThanOrEqual(0);
        expect(s.x + halfW, `${preset}:${s.id}`).toBeLessThanOrEqual(100);
        expect(s.y - halfH, `${preset}:${s.id}`).toBeGreaterThanOrEqual(0);
        // Au mur (le sol commence à 74 %).
        expect(s.y + halfH, `${preset}:${s.id}`).toBeLessThanOrEqual(74);
      }
    }
  });

  it('décors : 4 couleurs, un décor offert par défaut', () => {
    for (const d of DECORS) {
      expect(d.colors).toHaveLength(4);
      for (const c of d.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(findDecor(DEFAULT_DECOR)?.starter).toBe(true);
  });

  it('emplacements VIP réservés aux VIP', () => {
    expect(usableSlots('club', false)).toHaveLength(6);
    expect(usableSlots('club', true)).toHaveLength(8);
    expect(usableSlots('inconnu', false)).toHaveLength(6);
  });

  it('modification validée : champs connus seulement', () => {
    expect(loungeUpdateSchema.safeParse({ decor: 'club', cards: [{ slot: 'a', trackId: 'x' }], ambientTrackId: null }).success).toBe(true);
    expect(loungeUpdateSchema.safeParse({ owner: 'x' }).success).toBe(false);
    expect(loungeUpdateSchema.safeParse({ cards: [{ slot: 'z', trackId: 'x' }] }).success).toBe(false);
    expect(loungeUpdateSchema.safeParse({ decor: 'Pas Bon' }).success).toBe(false);
  });
});
