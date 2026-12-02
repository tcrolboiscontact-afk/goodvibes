import { describe, expect, it } from 'vitest';
import {
  AVATAR_ITEMS,
  AVATAR_LAYERS,
  AVATAR_PRESETS,
  DEFAULT_AVATAR,
  HAIR_COLORS,
  avatarUrl,
  decodeAvatar,
  encodeAvatar,
  isValidAvatar,
  ownedAvatar,
  renderAvatarSvg,
  seededAvatar,
  type AvatarConfig,
} from '../src/index.js';

describe('avatar en couches (demande de Tim, 02/12/2026)', () => {
  it('catalogue : clés uniques, dessin connu pour sa couche, couleurs au bon format', () => {
    const keys = AVATAR_ITEMS.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const it of AVATAR_ITEMS) {
      expect(it.key).toMatch(/^[a-z0-9_]{1,40}$/);
      expect(AVATAR_PRESETS[it.layer] as readonly string[], it.key).toContain(it.preset);
      for (const c of it.colors ?? []) expect(c, it.key).toMatch(/^#[0-9a-f]{6}$/i);
    }
    for (const c of HAIR_COLORS) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('chaque couche obligatoire a des pièces offertes ; l’avatar par défaut est fait de pièces offertes', () => {
    for (const layer of ['body', 'face', 'hair', 'outfit'] as const) {
      expect(AVATAR_ITEMS.some((i) => i.layer === layer && i.starter), layer).toBe(true);
    }
    expect(isValidAvatar(DEFAULT_AVATAR)).toBe(true);
    for (const layer of AVATAR_LAYERS) {
      const k = DEFAULT_AVATAR[layer];
      if (k) expect(AVATAR_ITEMS.find((i) => i.key === k)?.starter, layer).toBe(true);
    }
  });

  it('code compact : aller-retour, et refus d’une pièce inconnue ou dans la mauvaise couche', () => {
    const full: AvatarConfig = { body: 'skin_5', face: 'sing', hair: 'mohawk', hairColor: 11, outfit: 'sequin', jewelry: 'chain', glasses: 'visor', headwear: 'crown' };
    expect(decodeAvatar(encodeAvatar(full))).toEqual(full);
    expect(decodeAvatar(encodeAvatar(DEFAULT_AVATAR))).toEqual(DEFAULT_AVATAR);
    expect(decodeAvatar('skin_1.smile.short.1.tee.-.-')).toBeNull();
    expect(decodeAvatar('skin_1.smile.tee.1.short.-.-.-')).toBeNull();
    expect(decodeAvatar('skin_1.smile.short.99.tee.-.-.-')).toBeNull();
    expect(decodeAvatar('skin_1.smile.short.1.tee.-.-.<script>')).toBeNull();
    expect(avatarUrl(DEFAULT_AVATAR)).toBe('/api/avatar/skin_2.smile.short.1.tee.-.-.-.svg');
  });

  it('dessin : SVG léger, sans script ni lien externe, pour toutes les pièces', () => {
    for (const it of AVATAR_ITEMS) {
      const cfg = { ...DEFAULT_AVATAR, [it.layer]: it.key };
      for (const crop of ['head', 'full'] as const) {
        const svg = renderAvatarSvg(cfg, crop);
        expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), it.key).toBe(true);
        expect(svg).not.toMatch(/<script|href=|javascript:|NaN|undefined/);
        expect(svg.length, it.key).toBeLessThan(6000);
      }
    }
  });

  it('avatar d’invité tiré de son identifiant : stable, valide, varié', () => {
    expect(seededAvatar('abc')).toEqual(seededAvatar('abc'));
    const many = new Set(Array.from({ length: 40 }, (_, i) => encodeAvatar(seededAvatar(`joueur-${i}`))));
    expect(many.size).toBeGreaterThan(20);
    for (let i = 0; i < 40; i++) expect(isValidAvatar(seededAvatar(`x${i}`))).toBe(true);
  });

  it('pièce non possédée : remplacée par celle par défaut (ou retirée pour une couche facultative)', () => {
    const cfg: AvatarConfig = { ...DEFAULT_AVATAR, hair: 'mohawk', glasses: 'shades', face: 'grin' };
    expect(ownedAvatar(cfg, () => false)).toEqual({ ...DEFAULT_AVATAR, face: 'grin' });
    expect(ownedAvatar(cfg, () => true)).toEqual(cfg);
  });
});
