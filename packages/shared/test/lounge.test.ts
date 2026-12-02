import { describe, expect, it } from 'vitest';
import { DECORS, DECOR_LAYOUTS, DECOR_PRESETS, DEFAULT_DECOR, FURNITURE, FURNITURE_PRESETS, LOUNGE_SLOT_IDS, findDecor, fitsSpot, loungeUpdateSchema, usableSlots } from '../src/index.js';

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

describe('meubles de Ma salle (étape 4, 02/12/2026)', () => {
  it('chaque meuble : dessin de sa place, 2 couleurs, place correcte', () => {
    for (const f of FURNITURE) {
      expect(FURNITURE_PRESETS[f.place] as readonly string[], f.key).toContain(f.preset);
      expect(f.colors).toHaveLength(2);
      for (const c of f.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
      if (f.preset === 'text') expect(f.text?.length ?? 0).toBeGreaterThan(0);
      expect(fitsSpot(f, 'sign')).toBe(f.place === 'sign');
      expect(fitsSpot(f, 'left')).toBe(f.place === 'floor');
    }
    expect(FURNITURE.some((f) => f.starter)).toBe(true);
    expect(FURNITURE.filter((f) => f.vip).length).toBeGreaterThanOrEqual(2);
  });

  it('schéma : places connues seulement, null pour vider', () => {
    expect(loungeUpdateSchema.safeParse({ furniture: { left: 'jukebox', sign: null } }).success).toBe(true);
    expect(loungeUpdateSchema.safeParse({ furniture: { middle: 'jukebox' } }).success).toBe(false);
    expect(loungeUpdateSchema.safeParse({ furniture: { left: 'Jukebox!' } }).success).toBe(false);
  });

  it('décor exclusif VIP : emplacements a à h, g et h VIP', () => {
    const vip = DECORS.filter((d) => d.vip);
    expect(vip.length).toBeGreaterThanOrEqual(1);
    for (const d of vip) expect(DECOR_LAYOUTS[d.preset].slots.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  });
});
