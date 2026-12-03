import { CLOTH_PALETTES, DEFAULT_AVATAR, HAIR_PALETTES, findAvatarItem, type AVATAR_LAYERS, type AvatarConfig, type AvatarCosmetic } from './catalog.js';

/** Dossier public des images (apps/web/public/avatar/v2). Changer de version si on régénère tout. */
export const AVATAR_ASSET_BASE = '/avatar/v2';

/**
 * Une image à empiler. hair : à recolorer (couleur des cheveux) ; tint : zone d'un vêtement à
 * recolorer (index dans CLOTH_PALETTES) ; mask : masque alpha (chapeau qui cache les cheveux).
 */
export interface AvatarDrawLayer {
  file: string;
  hair?: boolean;
  tint?: number;
  mask?: string;
}

/**
 * Ordre d'empilement, du fond vers l'avant : cheveux de derrière, corps, bas, chaussures, haut,
 * cou, visage, oreilles, cheveux de devant, chapeau. Les chaussures passent devant le bas (collants,
 * leggings : retour de Tim du 03/12/2026), la veste sur le pantalon, les mèches sur les lunettes.
 */
export function avatarDrawList(cfg: AvatarConfig): AvatarDrawLayer[] {
  const get = (layer: (typeof AVATAR_LAYERS)[number]): AvatarCosmetic | null => {
    const k = cfg[layer];
    const it = k === null ? null : (findAvatarItem(k) ?? findAvatarItem(DEFAULT_AVATAR[layer]));
    return it && it.layer === layer ? it : null;
  };
  const hat = get('headwear');
  const hair = get('hair');
  const mask = hat?.hidesHair ? `${hat.file}-mask` : undefined;
  const out: AvatarDrawLayer[] = [];
  if (hair?.back) out.push({ file: `${hair.file}-back`, hair: true, mask });
  for (const l of ['body', 'bottom', 'shoes', 'top', 'neck', 'face', 'ears'] as const) {
    const it = get(l);
    if (!it) continue;
    out.push({ file: it.file });
    const t = (cfg.tints as Record<string, number | undefined> | undefined)?.[l];
    if (t !== undefined && it.zone) out.push({ file: `${it.file}-zone`, tint: t });
  }
  if (hair) out.push({ file: `${hair.file}-front`, hair: true, mask });
  if (hat) {
    out.push({ file: hat.file });
    const t = cfg.tints?.headwear;
    if (t !== undefined && hat.zone) out.push({ file: `${hat.file}-zone`, tint: t });
  }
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
type Gradient = { stops: Array<[number, [number, number, number]]>; table: (v: number) => [number, number, number] };

export function hairGradient(color: number): Gradient {
  return paletteGradient(HAIR_PALETTES[color] ?? HAIR_PALETTES[1]);
}

/** Dégradé de la zone recolorable d'un vêtement (CLOTH_PALETTES). */
export function clothGradient(color: number): Gradient {
  return paletteGradient(CLOTH_PALETTES[color] ?? CLOTH_PALETTES[0]);
}

/** Dégradé d'une couche à recolorer (cheveux ou zone de vêtement). */
export function layerGradient(l: AvatarDrawLayer, cfg: AvatarConfig): Gradient | null {
  if (l.hair) return hairGradient(cfg.hairColor);
  if (l.tint !== undefined) return clothGradient(l.tint);
  return null;
}

function paletteGradient(palette: readonly string[]): Gradient {
  const [base, shadow, light] = palette.map(rgb) as [[number, number, number], [number, number, number], [number, number, number]];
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
  return gradientTables(hairGradient(color));
}

export function gradientTables({ table }: Gradient): [string, string, string] {
  const pts = Array.from({ length: 17 }, (_, i) => table(i / 16));
  return [0, 1, 2].map((c) => pts.map((p) => (p[c]! / 255).toFixed(3)).join(' ')) as [string, string, string];
}
