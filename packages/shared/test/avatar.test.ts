import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AVATAR_ITEMS,
  AVATAR_LAYERS,
  DEFAULT_AVATAR,
  HAIR_PALETTES,
  LEGACY_AVATAR_GRANTS,
  OPTIONAL_LAYERS,
  avatarDrawList,
  avatarUrl,
  decodeAvatar,
  encodeAvatar,
  findAvatarItem,
  hairFilterTables,
  hairGradient,
  isValidAvatar,
  legacyAvatarGrantIds,
  ownedAvatar,
  readAvatar,
  seededAvatar,
  type AvatarConfig,
} from '../src/index.js';

const ASSETS = resolve(__dirname, '../../../apps/web/public/avatar/v2');

describe('avatar illustré en couches (demande de Tim, 03/12/2026)', () => {
  it('catalogue : clés uniques, chaque image existe dans le dossier public', () => {
    const keys = AVATAR_ITEMS.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(AVATAR_ITEMS.length).toBeGreaterThanOrEqual(124);
    for (const it of AVATAR_ITEMS) {
      expect(it.key).toMatch(/^[a-z0-9_]{1,40}$/);
      const files = it.layer === 'hair' ? [`${it.file}-front.webp`, ...(it.back ? [`${it.file}-back.webp`] : [])] : [`${it.file}.webp`];
      if (it.zone) files.push(`${it.file}-zone.webp`);
      if (it.hidesHair) files.push(`${it.file}-mask.png`);
      for (const f of files) expect(existsSync(resolve(ASSETS, f)), f).toBe(true);
      const [x1, y1, x2, y2] = it.bbox;
      expect(x1 < x2 && y1 < y2 && x2 <= 512 && y2 <= 768, it.key).toBe(true);
    }
  });

  it('chaque couche obligatoire a des pièces offertes ; l’avatar par défaut est fait de pièces offertes', () => {
    for (const layer of AVATAR_LAYERS.filter((l) => !OPTIONAL_LAYERS.includes(l))) {
      expect(AVATAR_ITEMS.some((i) => i.layer === layer && i.starter), layer).toBe(true);
    }
    expect(isValidAvatar(DEFAULT_AVATAR)).toBe(true);
    for (const layer of AVATAR_LAYERS) {
      const k = DEFAULT_AVATAR[layer];
      if (k) expect(findAvatarItem(k)?.starter, layer).toBe(true);
    }
  });

  it('code compact : aller-retour, et refus d’une pièce inconnue ou dans la mauvaise couche', () => {
    const full: AvatarConfig = { body: 'skin_5', hair: 'hair_19', hairColor: 13, top: 'top_02', bottom: 'bot_10', shoes: 'shoe_14', headwear: 'hat_04', ears: 'ear_08', neck: 'neck_03', face: 'face_05' };
    expect(decodeAvatar(encodeAvatar(full))).toEqual(full);
    expect(decodeAvatar(encodeAvatar(DEFAULT_AVATAR))).toEqual(DEFAULT_AVATAR);
    expect(decodeAvatar('2.skin_1.hair_01.1.top_05.bot_01.shoe_03.-.-.-')).toBeNull();
    expect(decodeAvatar('2.skin_1.top_05.1.hair_01.bot_01.shoe_03.-.-.-.-')).toBeNull();
    expect(decodeAvatar('2.skin_1.hair_01.99.top_05.bot_01.shoe_03.-.-.-.-')).toBeNull();
    expect(decodeAvatar('2.skin_1.hair_01.1.top_05.bot_01.shoe_03.-.-.-.<script>')).toBeNull();
    expect(avatarUrl(DEFAULT_AVATAR)).toBe('/api/avatar/2.skin_2.hair_01.1.top_05.bot_01.shoe_03.-.-.-.-.webp?v=3');
    expect(avatarUrl(DEFAULT_AVATAR, 'full')).toMatch(/\.webp\?v=\d+&crop=full$/);
  });

  it('anciens avatars SVG (avant le 03/12/2026) : relus et convertis', () => {
    const old = { body: 'skin_5', face: 'sing', hair: 'mohawk', hairColor: 11, outfit: 'jacket', jewelry: 'hoops', glasses: 'shades', headwear: 'crown' };
    const cfg = readAvatar(old)!;
    expect(cfg).toEqual({ body: 'skin_5', hair: 'hair_28', hairColor: 11, top: 'top_15', bottom: 'bot_11', shoes: 'shoe_03', headwear: 'hat_12', ears: 'ear_01', neck: null, face: 'face_02' });
    expect(decodeAvatar('skin_2.smile.short.1.tee.chain.-.-')).toEqual({ ...DEFAULT_AVATAR, top: 'top_06', bottom: 'bot_03', neck: 'neck_01' });
    expect(decodeAvatar('skin_2.smile.inconnu.1.tee.-.-.-')).toBeNull();
    expect(readAvatar({ nimporte: 'quoi' })).toBeNull();
  });

  it('pièces achetées avant le 03/12/2026 : chaque ancienne pièce donne des pièces qui existent', () => {
    for (const [old, keys] of Object.entries(LEGACY_AVATAR_GRANTS)) {
      for (const k of keys) expect(findAvatarItem(k), `${old} → ${k}`).not.toBeNull();
    }
    expect(legacyAvatarGrantIds(['avatar:jacket', 'avatar:hoops', 'frame:x'])).toEqual(['avatar:top_15', 'avatar:bot_11', 'avatar:ear_01']);
  });

  it('empilement : cheveux de derrière au fond, chapeau devant, masque quand le chapeau cache les cheveux', () => {
    const cfg: AvatarConfig = { ...DEFAULT_AVATAR, hair: 'hair_17', headwear: 'hat_01', face: 'face_01', neck: 'neck_06' };
    const list = avatarDrawList(cfg).map((l) => l.file);
    expect(list[0]).toBe('HAIR-17-back');
    expect(list.at(-1)).toBe('HAT-01');
    expect(list.at(-2)).toBe('HAIR-17-front');
    expect(list.indexOf('BOT-01')).toBeLessThan(list.indexOf('TOP-05'));
    // Chaussures devant le bas (collants, leggings : retour de Tim du 03/12/2026).
    expect(list.indexOf('BOT-01')).toBeLessThan(list.indexOf('SHOE-03'));
    expect(avatarDrawList(cfg).filter((l) => l.hair).every((l) => l.mask === 'HAT-01-mask')).toBe(true);
    expect(avatarDrawList({ ...cfg, headwear: 'hat_07' }).some((l) => l.mask)).toBe(false);
  });

  it('« Aucun » sur toutes les couches sauf la peau ; couleur unie d’un vêtement dans le code', () => {
    const nude: AvatarConfig = { ...DEFAULT_AVATAR, hair: null, top: null, bottom: null, shoes: null };
    expect(isValidAvatar(nude)).toBe(true);
    expect(decodeAvatar(encodeAvatar(nude))).toEqual(nude);
    expect(avatarDrawList(nude).map((l) => l.file)).toEqual(['body-2']);
    expect(isValidAvatar({ ...DEFAULT_AVATAR, body: null as unknown as string })).toBe(false);
    const zoned = AVATAR_ITEMS.find((i) => i.layer === 'top' && i.zone)!;
    const tinted: AvatarConfig = { ...DEFAULT_AVATAR, top: zoned.key, tints: { top: 4 } };
    expect(encodeAvatar(tinted)).toContain(`.${zoned.key}~4.`);
    expect(decodeAvatar(encodeAvatar(tinted))).toEqual(tinted);
    expect(avatarDrawList(tinted).find((l) => l.tint !== undefined)).toEqual({ file: `${zoned.file}-zone`, tint: 4 });
    expect(decodeAvatar(encodeAvatar(tinted).replace('~4', '~99'))).toBeNull();
    expect(decodeAvatar(encodeAvatar(tinted).replace('~4', '~4~1'))).toBeNull();
    const plain = AVATAR_ITEMS.find((i) => i.layer === 'top' && !i.zone);
    if (plain) expect(isValidAvatar({ ...DEFAULT_AVATAR, top: plain.key, tints: { top: 1 } })).toBe(false);
    expect(ownedAvatar(tinted, () => false)).toEqual(DEFAULT_AVATAR);
  });

  it('couleurs de cheveux : dégradé du trait au reflet, tables du filtre valides', () => {
    for (let c = 0; c < HAIR_PALETTES.length; c++) {
      const { table } = hairGradient(c);
      const dark = table(0);
      const light = table(1);
      expect(dark.reduce((a, b) => a + b)).toBeLessThan(light.reduce((a, b) => a + b));
      for (const t of hairFilterTables(c)) {
        const vals = t.split(' ').map(Number);
        expect(vals).toHaveLength(17);
        expect(vals.every((v) => v >= 0 && v <= 1)).toBe(true);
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
    const cfg: AvatarConfig = { ...DEFAULT_AVATAR, hair: 'hair_28', face: 'face_02', top: 'top_02' };
    expect(ownedAvatar(cfg, () => false)).toEqual(DEFAULT_AVATAR);
    expect(ownedAvatar(cfg, () => true)).toEqual(cfg);
  });
});
