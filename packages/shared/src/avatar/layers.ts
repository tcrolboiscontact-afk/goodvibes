import { DEFAULT_AVATAR, HAIR_PALETTES, findAvatarItem, type AVATAR_LAYERS, type AvatarConfig, type AvatarCosmetic } from './catalog.js';

/** Dossier public des images (apps/web/public/avatar/v2). Changer de version si on régénère tout. */
export const AVATAR_ASSET_BASE = '/avatar/v2';

/** Une image à empiler. hair : à recolorer ; mask : masque alpha (chapeau qui cache les cheveux). */
export interface AvatarDrawLayer {
  file: string;
  hair?: boolean;
  mask?: string;
}

/**
 * Ordre d'empilement, du fond vers l'avant : cheveux de derrière, corps, chaussures, bas, haut,
 * cou, visage, oreilles, cheveux de devant, chapeau. Le pantalon passe sur les chaussures, la veste
 * sur le pantalon, les mèches sur les lunettes.
 */
export function avatarDrawList(cfg: AvatarConfig): AvatarDrawLayer[] {
  const get = (layer: (typeof AVATAR_LAYERS)[number]): AvatarCosmetic | null => {
    const k = cfg[layer];
    const it = findAvatarItem(k) ?? (k === null ? null : findAvatarItem(DEFAULT_AVATAR[layer]));
    return it && it.layer === layer ? it : null;
  };
  const hat = get('headwear');
  const hair = get('hair');
  const mask = hat?.hidesHair ? `${hat.file}-mask` : undefined;
  const out: AvatarDrawLayer[] = [];
  if (hair?.back) out.push({ file: `${hair.file}-back`, hair: true, mask });
  for (const l of ['body', 'shoes', 'bottom', 'top', 'neck', 'face', 'ears'] as const) {
    const it = get(l);
    if (it) out.push({ file: it.file });
  }
  if (hair) out.push({ file: `${hair.file}-front`, hair: true, mask });
  if (hat) out.push({ file: hat.file });
  return out;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Dégradé des cheveux : la luminosité du gris (0 à 1) devient une couleur. Points : trait (0),
 * ombre (0,35), teinte (0,62), reflet (1). Donne aussi les tables du filtre SVG (une par canal).
 */
export function hairGradient(color: number): { stops: Array<[number, [number, number, number]]>; table: (v: number) => [number, number, number] } {
  const [base, shadow, light] = (HAIR_PALETTES[color] ?? HAIR_PALETTES[1]).map(rgb) as [[number, number, number], [number, number, number], [number, number, number]];
  const line: [number, number, number] = [Math.round(shadow[0] * 0.35), Math.round(shadow[1] * 0.35), Math.round(shadow[2] * 0.35)];
  const stops: Array<[number, [number, number, number]]> = [
    [0, line],
    [0.35, shadow],
    [0.62, base],
    [1, light],
  ];
  const table = (v: number): [number, number, number] => {
    const x = Math.min(1, Math.max(0, v));
    for (let i = 1; i < stops.length; i++) {
      const [x1, c1] = stops[i]!;
      const [x0, c0] = stops[i - 1]!;
      if (x <= x1) {
        const t = (x - x0) / (x1 - x0 || 1);
        return [0, 1, 2].map((j) => Math.round(c0[j]! + (c1[j]! - c0[j]!) * t)) as [number, number, number];
      }
    }
    return light;
  };
  return { stops, table };
}

/** Valeurs « tableValues » de feComponentTransfer (canaux r, g, b), 17 points de 0 à 1. */
export function hairFilterTables(color: number): [string, string, string] {
  const { table } = hairGradient(color);
  const pts = Array.from({ length: 17 }, (_, i) => table(i / 16));
  return [0, 1, 2].map((c) => pts.map((p) => (p[c]! / 255).toFixed(3)).join(' ')) as [string, string, string];
}
