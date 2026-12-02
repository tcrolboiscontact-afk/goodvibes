import type { VisualBase } from '../shop/catalog.js';

/**
 * MEUBLES DE « MA SALLE » (demande de Tim, 02/12/2026, étape 4) : le fichier à remplir pour en
 * ajouter. Mode d'emploi : docs/MA_SALLE.md.
 *
 * Trois places dans chaque salle, quel que soit le décor : deux au sol (à gauche et à droite de
 * l'avatar) et l'enseigne lumineuse au mur (elle remplace celle du décor). Un meuble = un dessin
 * SVG (`preset`, dans apps/web/src/components/lounge/Furniture.tsx) + deux couleurs.
 */

export const FURNITURE_SPOTS = ['left', 'right', 'sign'] as const;
export type FurnitureSpot = (typeof FURNITURE_SPOTS)[number];

export const FURNITURE_SPOT_LABEL: Record<FurnitureSpot, string> = {
  left: 'Au sol, à gauche',
  right: 'Au sol, à droite',
  sign: 'Enseigne au mur',
};

/** floor : posé au sol (places gauche et droite) ; sign : enseigne néon (place du mur). */
export type FurniturePlace = 'floor' | 'sign';

export const FURNITURE_PRESETS = {
  floor: ['plant', 'turntables', 'guitar', 'synth', 'jukebox', 'amp', 'piano'],
  sign: ['heart', 'note', 'bolt', 'text', 'diamond'],
} as const satisfies Record<FurniturePlace, readonly string[]>;

export interface FurnitureCosmetic extends VisualBase {
  kind: 'furniture';
  place: FurniturePlace;
  preset: string;
  /** Couleur principale, couleur d'accent. */
  colors: [string, string];
  /** Enseigne `text` : le mot écrit en néon (12 caractères au plus). */
  text?: string;
}

const floor = (r: Omit<FurnitureCosmetic, 'kind' | 'place'>): FurnitureCosmetic => ({ kind: 'furniture', place: 'floor', ...r });
const sign = (r: Omit<FurnitureCosmetic, 'kind' | 'place'>): FurnitureCosmetic => ({ kind: 'furniture', place: 'sign', ...r });

export const FURNITURE: readonly FurnitureCosmetic[] = [
  // Au sol.
  floor({ key: 'plant', label: 'Plante verte', rarity: 'common', preset: 'plant', colors: ['#22c55e', '#b45309'], description: 'Un peu de vert près des enceintes', starter: true }),
  floor({ key: 'turntables', label: 'Platines vinyles', rarity: 'rare', preset: 'turntables', colors: ['#27272a', '#d946ef'], description: 'Deux platines sur leur meuble' }),
  floor({ key: 'guitar', label: 'Guitare électrique', rarity: 'rare', preset: 'guitar', colors: ['#dc2626', '#f5f5f4'], description: 'Rouge, sur son support' }),
  floor({ key: 'synth', label: 'Synthétiseur', rarity: 'epic', preset: 'synth', colors: ['#1f2937', '#f97316'], description: 'Clavier et boutons qui brillent' }),
  floor({ key: 'jukebox', label: 'Jukebox', rarity: 'epic', preset: 'jukebox', colors: ['#7c2d12', '#fbbf24'], description: 'Le jukebox des années 50, lumières comprises' }),
  floor({ key: 'amp', label: 'Ampli vintage', rarity: 'rare', preset: 'amp', colors: ['#3f2a1d', '#e7d3a8'], description: 'Ampli à lampes trouvé dans un coffre', chest: true }),
  // Exclusivités VIP.
  floor({ key: 'piano_gold', label: 'Piano à queue doré', rarity: 'legendary', preset: 'piano', colors: ['#1c1917', '#fbbf24'], description: 'Piano noir et or, réservé aux VIP', vip: true, forSale: false }),
  floor({ key: 'jukebox_diamond', label: 'Jukebox diamant', rarity: 'mythic', preset: 'jukebox', colors: ['#0c4a6e', '#67e8f9'], description: 'Jukebox bleu glacier, réservé aux VIP', vip: true, forSale: false }),
  // Enseignes néon.
  sign({ key: 'neon_heart', label: 'Néon cœur', rarity: 'common', preset: 'heart', colors: ['#f472b6', '#ffffff'], description: 'Un cœur rose au mur' }),
  sign({ key: 'neon_note', label: 'Néon note', rarity: 'rare', preset: 'note', colors: ['#22d3ee', '#ffffff'], description: 'Une double croche bleue' }),
  sign({ key: 'neon_bolt', label: 'Néon éclair', rarity: 'rare', preset: 'bolt', colors: ['#facc15', '#ffffff'], description: 'Un éclair jaune électrique' }),
  sign({ key: 'neon_on_air', label: 'Néon ON AIR', rarity: 'epic', preset: 'text', text: 'ON AIR', colors: ['#ef4444', '#ffffff'], description: 'Le voyant rouge des studios' }),
  sign({ key: 'neon_vip', label: 'Néon diamant VIP', rarity: 'mythic', preset: 'diamond', colors: ['#67e8f9', '#ffffff'], description: 'Un diamant qui scintille, réservé aux VIP', vip: true, forSale: false }),
];

export function findFurniture(key: string | null | undefined): FurnitureCosmetic | null {
  return (key && FURNITURE.find((f) => f.key === key)) || null;
}

/** Place correcte pour ce meuble ? (gauche et droite : au sol ; mur : enseigne). */
export function fitsSpot(item: FurnitureCosmetic, spot: FurnitureSpot): boolean {
  return spot === 'sign' ? item.place === 'sign' : item.place === 'floor';
}

export type LoungeFurniture = Record<FurnitureSpot, string | null>;
export const NO_FURNITURE: LoungeFurniture = { left: null, right: null, sign: null };
