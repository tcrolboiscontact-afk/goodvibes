import type { VisualBase } from '../shop/catalog.js';

/**
 * MEUBLES DE « MA SALLE » (demande de Tim, 02/12/2026 ; illustrés le 03/12/2026). Mode d'emploi :
 * docs/SALLES_ILLUSTREES.md.
 *
 * Places au sol : `left` et `right` (devant, de part et d'autre de l'avatar) existent dans tous les
 * décors ; `s3` à `s8` selon le décor (4 à 8 places, plus le décor est prestigieux, plus il y en
 * a ; demande de Tim du 03/12/2026). Plus l'enseigne néon au mur (`sign`). Les mêmes identifiants
 * partout : changer de décor garde les meubles, une place absente du décor est seulement masquée.
 * Un meuble = une illustration (`apps/web/public/lounge/v1/furniture/<clé>.webp`, + `-glow` pour
 * ses lumières) et sa hauteur réelle (mise à l'échelle selon la profondeur de la place).
 */

export const FLOOR_SPOTS = ['left', 'right', 's3', 's4', 's5', 's6', 's7', 's8'] as const;
export type FloorSpotId = (typeof FLOOR_SPOTS)[number];
export const FURNITURE_SPOTS = [...FLOOR_SPOTS, 'sign'] as const;
export type FurnitureSpot = (typeof FURNITURE_SPOTS)[number];

/** Position de chaque place au sol (pied du meuble), en % de la scène. */
export const FLOOR_SPOT_POS: Record<FloorSpotId, { x: number; y: number }> = {
  left: { x: 31, y: 88 },
  right: { x: 69, y: 88 },
  s3: { x: 30, y: 70 },
  s4: { x: 70, y: 70 },
  s5: { x: 17, y: 75 },
  s6: { x: 83, y: 75 },
  s7: { x: 11, y: 93 },
  s8: { x: 89, y: 93 },
};

/** Avatar debout au centre : pieds à 95 % de la hauteur, 52 % de la hauteur de la scène. */
export const LOUNGE_AVATAR = { x: 50, y: 95, height: 52, meters: 1.65 } as const;

/**
 * Échelle à une profondeur donnée (1 au premier plan, là où se tient l'avatar), mesurée sur la
 * salle de base : le pied du mur du fond est à 64 % de la hauteur, où tout paraît 0,56 fois plus petit.
 */
export function depthScale(y: number): number {
  return 0.56 + ((y - 64) * 0.44) / 31;
}

export const FURNITURE_SPOT_LABEL: Record<FurnitureSpot, string> = {
  left: 'Devant, à gauche',
  right: 'Devant, à droite',
  s3: 'Au fond, à gauche',
  s4: 'Au fond, à droite',
  s5: 'Coin gauche',
  s6: 'Coin droit',
  s7: 'Bord gauche',
  s8: 'Bord droit',
  sign: 'Enseigne au mur',
};

/** floor : posé au sol ; sign : enseigne néon (place du mur). */
export type FurniturePlace = 'floor' | 'sign';

export interface FurnitureCosmetic extends VisualBase {
  kind: 'furniture';
  place: FurniturePlace;
  /** Au sol : hauteur réelle en mètres (l'avatar mesure 1,65 m). */
  height?: number;
  /** A un calque « lumières » qui s'anime (jukebox, borne d'arcade…). */
  glow?: boolean;
}

const floor = (r: Omit<FurnitureCosmetic, 'kind' | 'place'>): FurnitureCosmetic => ({ kind: 'furniture', place: 'floor', ...r });
const sign = (r: Omit<FurnitureCosmetic, 'kind' | 'place'>): FurnitureCosmetic => ({ kind: 'furniture', place: 'sign', ...r });

/** Raretés et prix des nouveaux meubles : PROPOSITION (question 47). */
export const FURNITURE: readonly FurnitureCosmetic[] = [
  // Au sol (clés du 02/12/2026 inchangées).
  floor({ key: 'plant', label: 'Plante verte', rarity: 'common', height: 1.3, description: 'Un monstera dans son pot en terre cuite', starter: true }),
  floor({ key: 'turntables', label: 'Platines vinyles', rarity: 'rare', height: 1.1, glow: true, description: 'Deux platines sur leur meuble lumineux' }),
  floor({ key: 'guitar', label: 'Guitare électrique', rarity: 'rare', height: 1.1, description: 'Rouge, sur son support' }),
  floor({ key: 'synth', label: 'Synthétiseur', rarity: 'epic', height: 1.0, glow: true, description: 'Clavier et boutons qui brillent' }),
  floor({ key: 'jukebox', label: 'Jukebox', rarity: 'epic', height: 1.5, glow: true, description: 'Le jukebox des années 50, lumières comprises' }),
  floor({ key: 'amp', label: 'Ampli vintage', rarity: 'rare', height: 0.85, description: 'Ampli à lampes trouvé dans un coffre', chest: true }),
  floor({ key: 'beanbag', label: 'Pouf géant', rarity: 'common', height: 0.7, description: 'Un pouf lilas où l’on s’enfonce' }),
  floor({ key: 'sofa', label: 'Canapé rétro', rarity: 'rare', height: 0.85, description: 'Velours menthe et pieds dorés' }),
  floor({ key: 'speaker', label: 'Enceinte colonne', rarity: 'rare', height: 1.3, glow: true, description: 'Deux gros haut-parleurs et un anneau bleu' }),
  floor({ key: 'drums', label: 'Batterie', rarity: 'epic', height: 1.0, description: 'Une batterie orange pailletée' }),
  floor({ key: 'bass', label: 'Basse électrique', rarity: 'rare', height: 1.15, description: 'Turquoise, sur son support' }),
  floor({ key: 'mic_stand', label: 'Micro vintage', rarity: 'common', height: 1.6, description: 'Le micro chromé des crooners' }),
  floor({ key: 'vinyl_crate', label: 'Bac de vinyles', rarity: 'common', height: 0.85, description: 'Une caisse de disques sur un tabouret' }),
  floor({ key: 'floor_lamp', label: 'Lampadaire arc', rarity: 'common', height: 1.8, description: 'Une lumière douce sur la piste' }),
  floor({ key: 'arcade', label: 'Borne d’arcade', rarity: 'epic', height: 1.75, glow: true, description: 'Écran qui clignote et joystick' }),
  floor({ key: 'retro_tv', label: 'Télé rétro', rarity: 'rare', height: 1.1, glow: true, description: 'Télé cathodique et console de jeu' }),
  floor({ key: 'dj_booth', label: 'Table de DJ', rarity: 'epic', height: 1.15, glow: true, description: 'Contrôleur, ordinateur et façade lumineuse' }),
  floor({ key: 'lava_lamp', label: 'Lampe à lave géante', rarity: 'rare', height: 1.0, description: 'Des bulles orange qui montent et descendent' }),
  floor({ key: 'gramophone', label: 'Gramophone', rarity: 'legendary', height: 1.2, description: 'Pavillon doré et meuble ancien', chest: true }),
  // Exclusivités VIP.
  floor({ key: 'piano_gold', label: 'Piano à queue doré', rarity: 'legendary', height: 1.05, description: 'Piano noir et or, réservé aux VIP', vip: true, forSale: false }),
  floor({ key: 'jukebox_diamond', label: 'Jukebox diamant', rarity: 'mythic', height: 1.5, glow: true, description: 'Jukebox bleu glacier, réservé aux VIP', vip: true, forSale: false }),
  floor({ key: 'velvet_armchair', label: 'Fauteuil velours', rarity: 'legendary', height: 1.0, description: 'Velours bordeaux et pieds dorés, réservé aux VIP', vip: true, forSale: false }),
  floor({ key: 'mic_gold', label: 'Micro d’or', rarity: 'mythic', height: 1.4, description: 'Une statue de micro en or sur son socle de marbre, réservée aux VIP', vip: true, forSale: false }),
  floor({ key: 'harp_gold', label: 'Harpe dorée', rarity: 'mythic', height: 1.7, description: 'Une harpe d’or et de cristal, réservée aux VIP', vip: true, forSale: false }),
  // Enseignes néon (clés du 02/12/2026 inchangées).
  sign({ key: 'neon_heart', label: 'Néon cœur', rarity: 'common', description: 'Un cœur rose au mur' }),
  sign({ key: 'neon_note', label: 'Néon note', rarity: 'rare', description: 'Une double croche bleue' }),
  sign({ key: 'neon_bolt', label: 'Néon éclair', rarity: 'rare', description: 'Un éclair jaune électrique' }),
  sign({ key: 'neon_headphones', label: 'Néon casque', rarity: 'rare', description: 'Un casque vert fluo' }),
  sign({ key: 'neon_vinyl', label: 'Néon vinyle', rarity: 'rare', description: 'Un disque orange qui tourne' }),
  sign({ key: 'neon_star', label: 'Néon étoile', rarity: 'epic', description: 'Une étoile dorée et ses étincelles' }),
  sign({ key: 'neon_on_air', label: 'Néon ON AIR', rarity: 'epic', description: 'Le voyant rouge des studios' }),
  sign({ key: 'neon_crown', label: 'Néon couronne', rarity: 'legendary', description: 'Une couronne or et rose', chest: true }),
  sign({ key: 'neon_vip', label: 'Néon diamant VIP', rarity: 'mythic', description: 'Un diamant qui scintille, réservé aux VIP', vip: true, forSale: false }),
];

export function findFurniture(key: string | null | undefined): FurnitureCosmetic | null {
  return (key && FURNITURE.find((f) => f.key === key)) || null;
}

/** Place correcte pour ce meuble ? (au sol : meubles ; mur : enseigne). */
export function fitsSpot(item: FurnitureCosmetic, spot: FurnitureSpot): boolean {
  return spot === 'sign' ? item.place === 'sign' : item.place === 'floor';
}

export type LoungeFurniture = Record<FurnitureSpot, string | null>;
export const NO_FURNITURE: LoungeFurniture = Object.fromEntries(FURNITURE_SPOTS.map((s) => [s, null])) as LoungeFurniture;
