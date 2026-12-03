import type { FurnitureCosmetic, TrophyShape, TrophyTier } from '@musicover/shared';

/**
 * Illustrations de « Ma salle » (salles illustrées du 03/12/2026, docs/SALLES_ILLUSTREES.md) :
 * images WebP détourées dans `public/lounge/v1/`. Un meuble lumineux a un second calque
 * `-glow` (seulement ses lumières) dont l'opacité pulse.
 */

export const LOUNGE_ASSETS = '/lounge/v1';
export const furnitureSrc = (key: string, glow = false) => `${LOUNGE_ASSETS}/furniture/${key}${glow ? '-glow' : ''}.webp`;
export const neonSrc = (key: string) => `${LOUNGE_ASSETS}/neon/${key}.webp`;
export const trophySrc = (shape: TrophyShape) => `${LOUNGE_ASSETS}/trophy/${shape}.webp`;

/** Largeur / hauteur de chaque meuble détouré (mesurée sur les images, hauteur 400). */
const FURNITURE_WIDTH: Record<string, number> = {
  plant: 244,
  turntables: 398,
  guitar: 153,
  synth: 438,
  jukebox: 260,
  amp: 403,
  piano_gold: 366,
  jukebox_diamond: 264,
  beanbag: 416,
  sofa: 604,
  speaker: 197,
  drums: 412,
  bass: 166,
  mic_stand: 123,
  vinyl_crate: 265,
  floor_lamp: 180,
  arcade: 245,
  retro_tv: 323,
  dj_booth: 470,
  lava_lamp: 122,
  gramophone: 185,
  velvet_armchair: 353,
  mic_gold: 149,
  harp_gold: 253,
};
export const furnitureRatio = (key: string) => (FURNITURE_WIDTH[key] ?? 300) / 400;

/** Vignette (boutique, coffres, choix des meubles) : figée. */
export function FurnitureThumb({ item, className = '' }: { item: FurnitureCosmetic; className?: string }) {
  if (item.place === 'sign') {
    return <img src={neonSrc(item.key)} alt="" loading="lazy" decoding="async" draggable={false} className={`lg-neon-thumb object-contain ${className}`} />;
  }
  return <img src={furnitureSrc(item.key)} alt="" loading="lazy" decoding="async" draggable={false} className={`object-contain ${className}`} />;
}

/** Trophée de l'étagère : une forme argentée teintée selon le palier (bronze, argent, or, diamant). */
export function TrophyArt({ shape, tier, className = '' }: { shape: TrophyShape; tier: TrophyTier; className?: string }) {
  return <img src={trophySrc(shape)} alt="" loading="lazy" decoding="async" draggable={false} className={`lg-trophy-img lg-tier-${tier} ${className}`} />;
}
