import type { VisualBase } from '../shop/catalog.js';

/**
 * DÉCORS DE « MA SALLE » (demande de Tim, 02/12/2026) : le fichier à remplir pour en ajouter.
 * Mode d'emploi : docs/MA_SALLE.md.
 *
 * Un décor = un rendu (`preset`, dessiné en CSS dans apps/web/src/lounge.css) + des couleurs.
 * Le rendu fixe aussi les emplacements muraux où l'on pose ses cartes (`DECOR_LAYOUTS`).
 * Un même rendu avec d'autres couleurs donne un nouveau décor, sans code.
 */

export const DECOR_PRESETS = ['club', 'vinyl_shop', 'vip_lounge'] as const;
export type DecorPreset = (typeof DECOR_PRESETS)[number];

/**
 * Emplacements muraux. Les mêmes identifiants dans tous les décors : changer de décor garde les
 * cartes posées. Les deux derniers sont réservés aux VIP.
 */
export const LOUNGE_SLOT_IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type LoungeSlotId = (typeof LOUNGE_SLOT_IDS)[number];

/** poster : affiche scotchée ; frame : cadre épais ; cover : pochette de vinyle (disque qui dépasse). */
export const SLOT_STYLES = ['poster', 'frame', 'cover'] as const;
export type SlotStyle = (typeof SLOT_STYLES)[number];

export interface WallSlot {
  id: LoungeSlotId;
  /** Centre de l'emplacement, en % de la largeur (x) et de la hauteur (y) de la scène (16:9). */
  x: number;
  y: number;
  /** Largeur en % de la largeur de la scène (l'emplacement est carré). */
  w: number;
  style: SlotStyle;
  /** Inclinaison en degrés (affiches). */
  tilt?: number;
  /** Réservé aux VIP. */
  vip?: boolean;
}

export interface DecorLayout {
  slots: readonly WallSlot[];
}

/** Géométrie de chaque rendu (doit correspondre au dessin CSS). */
export const DECOR_LAYOUTS: Record<DecorPreset, DecorLayout> = {
  club: {
    slots: [
      { id: 'a', x: 12, y: 27, w: 11, style: 'poster', tilt: -4 },
      { id: 'b', x: 25, y: 35, w: 9, style: 'poster', tilt: 3 },
      { id: 'c', x: 12, y: 56, w: 8, style: 'cover' },
      { id: 'd', x: 88, y: 27, w: 11, style: 'poster', tilt: 4 },
      { id: 'e', x: 75, y: 35, w: 9, style: 'poster', tilt: -3 },
      { id: 'f', x: 88, y: 56, w: 8, style: 'cover' },
      { id: 'g', x: 36, y: 20, w: 8, style: 'frame', vip: true },
      { id: 'h', x: 64, y: 20, w: 8, style: 'frame', vip: true },
    ],
  },
  vinyl_shop: {
    slots: [
      { id: 'a', x: 9, y: 20, w: 9, style: 'cover' },
      { id: 'b', x: 20, y: 20, w: 9, style: 'cover' },
      { id: 'c', x: 32, y: 25, w: 9, style: 'frame' },
      { id: 'd', x: 68, y: 25, w: 9, style: 'frame' },
      { id: 'e', x: 80, y: 20, w: 9, style: 'cover' },
      { id: 'f', x: 91, y: 20, w: 9, style: 'cover' },
      { id: 'g', x: 42, y: 47, w: 7, style: 'cover', vip: true },
      { id: 'h', x: 58, y: 47, w: 7, style: 'cover', vip: true },
    ],
  },
  vip_lounge: {
    slots: [
      { id: 'a', x: 18, y: 27, w: 10, style: 'frame' },
      { id: 'b', x: 31, y: 41, w: 8, style: 'frame' },
      { id: 'c', x: 18, y: 54, w: 8, style: 'frame' },
      { id: 'd', x: 82, y: 27, w: 10, style: 'frame' },
      { id: 'e', x: 69, y: 41, w: 8, style: 'frame' },
      { id: 'f', x: 82, y: 54, w: 8, style: 'frame' },
      { id: 'g', x: 33, y: 17, w: 7, style: 'frame', vip: true },
      { id: 'h', x: 67, y: 17, w: 7, style: 'frame', vip: true },
    ],
  },
};

export interface DecorCosmetic extends VisualBase {
  kind: 'decor';
  preset: DecorPreset;
  /**
   * Couleurs du rendu, dans l'ordre : mur, accent 1, accent 2, sol. Le dessin CSS les reçoit en
   * variables --c0 à --c3.
   */
  colors: [string, string, string, string];
}

const decor = (r: Omit<DecorCosmetic, 'kind'>): DecorCosmetic => ({ kind: 'decor', ...r });

/** Décor installé tant que le joueur n'en a pas choisi un autre (offert à tous). */
export const DEFAULT_DECOR = 'club';

export const DECORS: readonly DecorCosmetic[] = [
  decor({ key: 'club', label: 'Boîte de nuit', rarity: 'common', preset: 'club', colors: ['#120a24', '#d946ef', '#22d3ee', '#1e1036'], description: 'Boule à facettes, cabine de DJ et piste lumineuse', starter: true }),
  decor({ key: 'vinyl_shop', label: 'Disquaire', rarity: 'rare', preset: 'vinyl_shop', colors: ['#2a1a12', '#f59e0b', '#ef4444', '#5b3a24'], description: 'Bacs de vinyles, comptoir en bois et enseigne néon' }),
  // Seulement dans les coffres (étape 3, 02/12/2026).
  // Exclusivité VIP (étape 4) : salon privé, velours et or.
  decor({ key: 'vip_lounge', label: 'Salon VIP', rarity: 'mythic', preset: 'vip_lounge', colors: ['#2a0a18', '#fbbf24', '#67e8f9', '#4a0e22'], description: 'Velours, lustre et cordon doré, réservé aux VIP', vip: true, forSale: false }),
  decor({ key: 'club_sunset', label: 'Club coucher de soleil', rarity: 'epic', preset: 'club', colors: ['#2a0b1e', '#fb923c', '#f472b6', '#3b0f2a'], description: 'La boîte de nuit aux couleurs du soleil couchant, trouvée dans un coffre', chest: true }),
];

export function findDecor(key: string | null | undefined): DecorCosmetic | null {
  return (key && DECORS.find((d) => d.key === key)) || null;
}

export function decorLayout(key: string | null | undefined): DecorLayout {
  return DECOR_LAYOUTS[(findDecor(key) ?? findDecor(DEFAULT_DECOR)!).preset];
}

/** Emplacements utilisables : les emplacements VIP seulement pour un VIP actif. */
export function usableSlots(decorKey: string | null | undefined, vip: boolean): readonly WallSlot[] {
  return decorLayout(decorKey).slots.filter((s) => vip || !s.vip);
}
