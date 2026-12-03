import type { AvatarConfig } from './catalog.js';

/**
 * Ancien avatar dessiné en SVG (02/12/2026 → 03/12/2026), remplacé par les pièces illustrées.
 * Sert seulement à relire les avatars enregistrés et à transférer les pièces achetées :
 * chaque ancienne pièce donne la pièce illustrée la plus proche (PROPOSITION, question 45).
 */
export interface LegacyAvatarConfig {
  body: string;
  face: string;
  hair: string;
  hairColor: number;
  outfit: string;
  jewelry: string | null;
  glasses: string | null;
  headwear: string | null;
}

/** Ancienne clé → nouvelles clés (une tenue donne un haut et un bas). */
export const LEGACY_AVATAR_GRANTS: Readonly<Record<string, readonly string[]>> = {
  // Peaux : mêmes clés.
  skin_1: ['skin_1'],
  skin_2: ['skin_2'],
  skin_3: ['skin_3'],
  skin_4: ['skin_4'],
  skin_5: ['skin_5'],
  skin_6: ['skin_6'],
  // Visages (expressions) : plus de couche dédiée, rien à transférer.
  smile: [],
  grin: [],
  cool: [],
  wink: [],
  surprised: [],
  sing: [],
  star_eyes: [],
  // Coiffures.
  short: ['hair_01'],
  long: ['hair_17'],
  curly: ['hair_24'],
  buzz: ['hair_06'],
  bob: ['hair_11'],
  bun: ['hair_21'],
  ponytail: ['hair_16'],
  spiky: ['hair_07'],
  mohawk: ['hair_28'],
  // Tenues → haut + bas.
  tee: ['top_06', 'bot_03'],
  hoodie: ['top_05', 'bot_01'],
  tee_red: ['top_23', 'bot_11'],
  band_tee: ['top_18', 'bot_11'],
  tracksuit: ['top_23', 'bot_15'],
  jacket: ['top_15', 'bot_11'],
  dress: ['top_14', 'bot_05'],
  suit: ['top_07', 'bot_06'],
  hoodie_neon: ['top_18', 'bot_09'],
  jacket_gold: ['top_01', 'bot_10'],
  suit_diamond: ['top_20', 'bot_06'],
  sequin_diamond: ['top_02', 'bot_13'],
  sequin: ['top_02', 'bot_13'],
  // Bijoux.
  hoops: ['ear_01'],
  pearls: ['neck_08'],
  chain: ['neck_01'],
  medallion: ['neck_09'],
  chain_diamond: ['neck_07'],
  // Lunettes.
  round: ['face_01'],
  shades: ['face_02'],
  heart: ['face_05'],
  visor: ['face_03'],
  // Casques et chapeaux.
  headphones: ['hat_07'],
  cap: ['hat_02'],
  beanie: ['hat_01'],
  cat_headphones: ['hat_11'],
  headphones_gold: ['hat_07'],
  crown_diamond: ['hat_12'],
  crown: ['hat_12'],
};

export const LEGACY_AVATAR_KEYS: ReadonlySet<string> = new Set(Object.keys(LEGACY_AVATAR_GRANTS));

/** Pièces illustrées données par des achats d'anciennes pièces (« avatar:clé »). */
export function legacyAvatarGrantIds(owned: Iterable<string>): string[] {
  const out: string[] = [];
  for (const id of owned) {
    if (!id.startsWith('avatar:')) continue;
    for (const k of LEGACY_AVATAR_GRANTS[id.slice('avatar:'.length)] ?? []) out.push(`avatar:${k}`);
  }
  return out;
}

/** Convertit un ancien avatar (couleur de cheveux : mêmes 12 premières teintes). */
export function legacyToAvatar(o: LegacyAvatarConfig): AvatarConfig {
  const one = (k: string | null, i = 0) => (k ? (LEGACY_AVATAR_GRANTS[k]?.[i] ?? null) : null);
  return {
    body: one(o.body) ?? 'skin_2',
    hair: one(o.hair) ?? 'hair_01',
    hairColor: Number.isInteger(o.hairColor) && o.hairColor >= 0 && o.hairColor < 12 ? o.hairColor : 1,
    top: one(o.outfit, 0) ?? 'top_05',
    bottom: one(o.outfit, 1) ?? 'bot_01',
    shoes: 'shoe_03',
    headwear: one(o.headwear),
    ears: o.jewelry && one(o.jewelry)?.startsWith('ear_') ? one(o.jewelry) : null,
    neck: o.jewelry && one(o.jewelry)?.startsWith('neck_') ? one(o.jewelry) : null,
    face: one(o.glasses),
  };
}
