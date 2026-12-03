import { z } from 'zod';
import type { VisualBase } from '../shop/catalog.js';
import { legacyToAvatar, type LegacyAvatarConfig, LEGACY_AVATAR_KEYS } from './legacy.js';

/**
 * AVATAR EN COUCHES, version illustrée (demande de Tim, 03/12/2026) : le fichier à remplir pour
 * ajouter une pièce. Mode d'emploi : docs/AVATAR.md, section « Ajouter une pièce ».
 *
 * Chaque pièce est une image WebP transparente de 512 x 768 px (apps/web/public/avatar/v2), découpée
 * dans une retouche Higgsfield du même mannequin : toutes les couches se superposent au pixel près.
 * La peau et la couleur des cheveux sont recalculées chez nous (rien à générer).
 */

export const AVATAR_LAYERS = ['body', 'hair', 'top', 'bottom', 'shoes', 'headwear', 'ears', 'neck', 'face'] as const;
export type AvatarLayer = (typeof AVATAR_LAYERS)[number];
/** Couches qu'on peut laisser vides. */
export const OPTIONAL_LAYERS: readonly AvatarLayer[] = ['headwear', 'ears', 'neck', 'face'];

export const AVATAR_LAYER_LABEL: Record<AvatarLayer, string> = {
  body: 'Peau',
  hair: 'Coiffure',
  top: 'Haut',
  bottom: 'Bas',
  shoes: 'Chaussures',
  headwear: 'Chapeau',
  ears: 'Oreilles',
  neck: 'Cou',
  face: 'Visage',
};

/** Taille commune de toutes les couches (px). */
export const AVATAR_CANVAS = { width: 512, height: 768 } as const;
/** Cadrage « tête et épaules » (pastilles rondes), dans le repère 512 x 768. */
export const AVATAR_HEAD_BOX = { x: 120, y: 8, size: 272 } as const;

export interface AvatarCosmetic extends VisualBase {
  kind: 'avatar';
  layer: AvatarLayer;
  /** Nom du fichier image (sans extension), ex. « HAIR-01 » ; « body-3 » pour une peau. */
  file: string;
  /** Rectangle occupé dans le repère 512 x 768 [x1, y1, x2, y2] : vignettes de l'éditeur. */
  bbox: [number, number, number, number];
  /** Coiffure : une partie passe derrière le corps (fichier « -back »). */
  back?: boolean;
  /** Chapeau : cache le haut des cheveux (masque « -mask.png »). */
  hidesHair?: boolean;
  /** Peau : couleur affichée dans l'éditeur. */
  swatch?: string;
}

const LAYER_OF_CODE = { HAIR: 'hair', TOP: 'top', BOT: 'bottom', SHOE: 'shoes', HAT: 'headwear', EAR: 'ears', NECK: 'neck', FACE: 'face' } as const;

type ItemInput = Omit<AvatarCosmetic, 'kind' | 'layer' | 'file' | 'description' | 'bbox'> & { bbox: number[]; description?: string };
const item = (layer: AvatarLayer, file: string, r: ItemInput): AvatarCosmetic => {
  if (LAYER_OF_CODE[file.split('-')[0] as keyof typeof LAYER_OF_CODE] !== layer) throw new Error(`avatar : ${file} n'est pas dans la couche ${layer}`);
  return { kind: 'avatar', layer, file, description: r.description ?? AVATAR_LAYER_LABEL[layer], ...r, bbox: r.bbox as AvatarCosmetic['bbox'] };
};

/**
 * Couleurs de cheveux, au choix et gratuites : [teinte, ombre, reflet]. Les cheveux sont dessinés
 * en gris argent puis recolorés par un dégradé (filtre SVG dans la page, même calcul côté serveur).
 */
export const HAIR_PALETTES = [
  ['#2a1d17', '#0d0907', '#5a463a'],
  ['#4a2c19', '#1d1009', '#8a6246'],
  ['#7a4c2b', '#33200f', '#b5865c'],
  ['#a0522d', '#4a2210', '#df9268'],
  ['#d9ae52', '#7d5b1c', '#f8e3a6'],
  ['#eee2c0', '#a3916a', '#fffbf2'],
  ['#a7adb8', '#4b5563', '#eef0f3'],
  ['#e0403a', '#6f1717', '#ffaaa2'],
  ['#ee5da8', '#7d1748', '#ffd0e8'],
  ['#4a8cf0', '#1d3a8a', '#c6dcff'],
  ['#3fc57a', '#145a30', '#c4f5d6'],
  ['#a463f0', '#47208f', '#ecdcff'],
  ['#5fe0d0', '#16706a', '#d6fffa'],
  ['#ff9a3c', '#8a3c0c', '#ffe0b8'],
] as const;
/** Couleur principale de chaque palette (pastilles de l'éditeur). */
export const HAIR_COLORS: readonly string[] = HAIR_PALETTES.map((p) => p[0]);

/** Peaux : toutes offertes (recolorées à partir du mannequin). */
const SKINS = ['#f9d7c3', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'];
const BODY_BBOX = [98, 38, 414, 735];

/*
 * Raretés, prix (déduits de la rareté), pièces offertes, de coffre et VIP : PROPOSITION du 03/12/2026,
 * à valider par Tim (docs/QUESTIONS_POUR_TIM.md, question 45).
 */
export const AVATAR_ITEMS: readonly AvatarCosmetic[] = [
  ...SKINS.map(
    (c, i): AvatarCosmetic => ({
      kind: 'avatar',
      layer: 'body',
      file: `body-${i + 1}`,
      key: `skin_${i + 1}`,
      label: `Teinte ${i + 1}`,
      rarity: 'common',
      swatch: c,
      bbox: BODY_BBOX as AvatarCosmetic['bbox'],
      description: 'Couleur de peau',
      starter: true,
    }),
  ),
  // Pièces illustrées. bbox : calculé par le script de découpe (docs/AVATAR.md), ne pas retoucher à la main.
  item('hair', 'HAIR-01', { key: 'hair_01', label: "Ébouriffé court", rarity: 'common', bbox: [188, 18, 327, 129], starter: true }),
  item('hair', 'HAIR-02', { key: 'hair_02', label: "Mèche rebelle", rarity: 'common', bbox: [187, 23, 317, 146] }),
  item('hair', 'HAIR-03', { key: 'hair_03', label: "Coupe au bol", rarity: 'common', bbox: [192, 31, 320, 117], starter: true }),
  item('hair', 'HAIR-04', { key: 'hair_04', label: "Mi-long en bataille", rarity: 'common', bbox: [181, 30, 330, 170] }),
  item('hair', 'HAIR-05', { key: 'hair_05', label: "Boucles courtes", rarity: 'rare', bbox: [171, 21, 340, 161] }),
  item('hair', 'HAIR-06', { key: 'hair_06', label: "Rasé dégradé", rarity: 'common', bbox: [206, 28, 307, 106], starter: true }),
  item('hair', 'HAIR-07', { key: 'hair_07', label: "Pics punk", rarity: 'epic', bbox: [208, 7, 328, 162] }),
  item('hair', 'HAIR-08', { key: 'hair_08', label: "Plaqué arrière", rarity: 'common', bbox: [201, 26, 313, 113] }),
  item('hair', 'HAIR-09', { key: 'hair_09', label: "Mulet", rarity: 'rare', bbox: [200, 25, 321, 173] }),
  item('hair', 'HAIR-10', { key: 'hair_10', label: "Antenne", rarity: 'common', bbox: [191, 15, 333, 165] }),
  item('hair', 'HAIR-11', { key: 'hair_11', label: "Carré plongeant", rarity: 'common', bbox: [199, 32, 322, 165], starter: true }),
  item('hair', 'HAIR-12', { key: 'hair_12', label: "Carré hime", rarity: 'common', bbox: [196, 31, 330, 209], starter: true, back: true }),
  item('hair', 'HAIR-13', { key: 'hair_13', label: "Deux chignons", rarity: 'rare', bbox: [179, 24, 335, 158] }),
  item('hair', 'HAIR-14', { key: 'hair_14', label: "Couettes hautes", rarity: 'epic', bbox: [146, 30, 363, 330], back: true }),
  item('hair', 'HAIR-15', { key: 'hair_15', label: "Couettes basses", rarity: 'rare', bbox: [183, 32, 337, 199], back: true }),
  item('hair', 'HAIR-16', { key: 'hair_16', label: "Queue de cheval", rarity: 'common', bbox: [200, 10, 359, 229], back: true }),
  item('hair', 'HAIR-17', { key: 'hair_17', label: "Longs lisses", rarity: 'common', bbox: [147, 32, 364, 373], starter: true, back: true }),
  item('hair', 'HAIR-18', { key: 'hair_18', label: "Longs ondulés", rarity: 'rare', bbox: [168, 31, 346, 284], back: true }),
  item('hair', 'HAIR-19', { key: 'hair_19', label: "Grosses anglaises", rarity: 'legendary', bbox: [119, 24, 395, 165], back: true }),
  item('hair', 'HAIR-20', { key: 'hair_20', label: "Tresses", rarity: 'rare', bbox: [194, 37, 319, 255], back: true }),
  item('hair', 'HAIR-21', { key: 'hair_21', label: "Chignon décoiffé", rarity: 'common', bbox: [198, 9, 321, 164] }),
  item('hair', 'HAIR-22', { key: 'hair_22', label: "Wolf cut long", rarity: 'rare', bbox: [192, 30, 334, 197], back: true }),
  item('hair', 'HAIR-23', { key: 'hair_23', label: "Coupe garçonne", rarity: 'common', bbox: [198, 28, 320, 127], starter: true }),
  item('hair', 'HAIR-24', { key: 'hair_24', label: "Afro", rarity: 'epic', bbox: [174, 19, 344, 166] }),
  item('hair', 'HAIR-25', { key: 'hair_25', label: "Dreadlocks", rarity: 'epic', bbox: [162, 9, 350, 228], back: true }),
  item('hair', 'HAIR-26', { key: 'hair_26', label: "Tresses plaquées", rarity: 'rare', bbox: [206, 36, 310, 165] }),
  item('hair', 'HAIR-27', { key: 'hair_27', label: "Raie au milieu", rarity: 'common', bbox: [193, 32, 324, 165], starter: true }),
  item('hair', 'HAIR-28', { key: 'hair_28', label: "Iroquois", rarity: 'epic', bbox: [212, 7, 307, 96] }),
  item('hair', 'HAIR-29', { key: 'hair_29', label: "Oreilles de chat", rarity: 'epic', bbox: [190, 27, 326, 164] }),
  item('hair', 'HAIR-30', { key: 'hair_30', label: "Demi-queue", rarity: 'common', bbox: [197, 17, 329, 181], back: true }),
  item('top', 'TOP-01', { key: 'top_01', label: "Bomber crème orange", rarity: 'epic', bbox: [109, 144, 403, 411] }),
  item('top', 'TOP-02', { key: 'top_02', label: "Parka camo pastel", rarity: 'legendary', bbox: [109, 142, 408, 464] }),
  item('top', 'TOP-03', { key: 'top_03', label: "Sweat slime", rarity: 'epic', bbox: [115, 142, 401, 417] }),
  item('top', 'TOP-04', { key: 'top_04', label: "Veste techwear verte", rarity: 'rare', bbox: [110, 139, 401, 478] }),
  item('top', 'TOP-05', { key: 'top_05', label: "Hoodie noir basique", rarity: 'common', bbox: [124, 140, 392, 391], starter: true }),
  item('top', 'TOP-06', { key: 'top_06', label: "T-shirt vinyle", rarity: 'common', bbox: [140, 171, 372, 425], starter: true }),
  item('top', 'TOP-07', { key: 'top_07', label: "Varsity violet", rarity: 'epic', bbox: [125, 150, 388, 385] }),
  item('top', 'TOP-08', { key: 'top_08', label: "Doudoune lavande", rarity: 'epic', bbox: [137, 142, 376, 340] }),
  item('top', 'TOP-09', { key: 'top_09', label: "Coupe-vent rétro", rarity: 'rare', bbox: [126, 147, 389, 379] }),
  item('top', 'TOP-10', { key: 'top_10', label: "Chemise hawaïenne", rarity: 'rare', bbox: [144, 155, 367, 375] }),
  item('top', 'TOP-11', { key: 'top_11', label: "Pull rayé", rarity: 'common', bbox: [112, 168, 401, 397] }),
  item('top', 'TOP-12', { key: 'top_12', label: "Veste en jean", rarity: 'rare', bbox: [112, 144, 401, 411] }),
  item('top', 'TOP-13', { key: 'top_13', label: "Maillot de basket", rarity: 'rare', bbox: [125, 168, 392, 433] }),
  item('top', 'TOP-14', { key: 'top_14', label: "Cardigan cosy", rarity: 'rare', bbox: [123, 162, 393, 396] }),
  item('top', 'TOP-15', { key: 'top_15', label: "Perfecto", rarity: 'epic', bbox: [125, 150, 392, 385] }),
  item('top', 'TOP-16', { key: 'top_16', label: "Hoodie oreilles d'ours", rarity: 'rare', bbox: [123, 141, 391, 402] }),
  item('top', 'TOP-17', { key: 'top_17', label: "Veste cargo kaki", rarity: 'common', bbox: [126, 149, 391, 410] }),
  item('top', 'TOP-18', { key: 'top_18', label: "Sweat néon", rarity: 'epic', bbox: [116, 169, 397, 423], chest: true }),
  item('top', 'TOP-19', { key: 'top_19', label: "Maillot de foot", rarity: 'common', bbox: [144, 158, 367, 364] }),
  item('top', 'TOP-20', { key: 'top_20', label: "Kimono streetwear", rarity: 'mythic', bbox: [120, 154, 391, 444], vip: true, forSale: false }),
  item('top', 'TOP-21', { key: 'top_21', label: "Polaire sherpa", rarity: 'rare', bbox: [119, 140, 403, 389] }),
  item('top', 'TOP-22', { key: 'top_22', label: "Gilet tactique", rarity: 'rare', bbox: [131, 142, 385, 379] }),
  item('top', 'TOP-23', { key: 'top_23', label: "Veste de survêt", rarity: 'common', bbox: [129, 137, 381, 379] }),
  item('top', 'TOP-24', { key: 'top_24', label: "Pull arc-en-ciel", rarity: 'epic', bbox: [120, 168, 398, 410] }),
  item('bottom', 'BOT-01', { key: 'bot_01', label: "Jogging noir menthe", rarity: 'common', bbox: [169, 334, 343, 673], starter: true }),
  item('bottom', 'BOT-02', { key: 'bot_02', label: "Cargo beige", rarity: 'common', bbox: [148, 335, 364, 678] }),
  item('bottom', 'BOT-03', { key: 'bot_03', label: "Jean large", rarity: 'common', bbox: [169, 335, 343, 706], starter: true }),
  item('bottom', 'BOT-04', { key: 'bot_04', label: "Short cycliste et legging", rarity: 'rare', bbox: [169, 335, 343, 660] }),
  item('bottom', 'BOT-05', { key: 'bot_05', label: "Jupe plissée", rarity: 'rare', bbox: [169, 334, 343, 735] }),
  item('bottom', 'BOT-06', { key: 'bot_06', label: "Pantalon à carreaux", rarity: 'rare', bbox: [169, 300, 343, 710] }),
  item('bottom', 'BOT-07', { key: 'bot_07', label: "Short de basket", rarity: 'common', bbox: [169, 334, 343, 551] }),
  item('bottom', 'BOT-08', { key: 'bot_08', label: "Salopette", rarity: 'epic', bbox: [169, 171, 343, 704] }),
  item('bottom', 'BOT-09', { key: 'bot_09', label: "Jogging camo", rarity: 'common', bbox: [183, 386, 329, 674] }),
  item('bottom', 'BOT-10', { key: 'bot_10', label: "Pantalon techwear", rarity: 'epic', bbox: [167, 334, 346, 695] }),
  item('bottom', 'BOT-11', { key: 'bot_11', label: "Jean noir déchiré", rarity: 'rare', bbox: [169, 334, 343, 687] }),
  item('bottom', 'BOT-12', { key: 'bot_12', label: "Short cargo", rarity: 'common', bbox: [169, 334, 343, 534] }),
  item('bottom', 'BOT-13', { key: 'bot_13', label: "Pantalon parachute", rarity: 'epic', bbox: [169, 339, 343, 703] }),
  item('bottom', 'BOT-14', { key: 'bot_14', label: "Jupe en jean", rarity: 'rare', bbox: [169, 334, 343, 698] }),
  item('bottom', 'BOT-15', { key: 'bot_15', label: "Survêt rouge", rarity: 'common', bbox: [169, 335, 343, 711] }),
  item('bottom', 'BOT-16', { key: 'bot_16', label: "Pantalon velours", rarity: 'rare', bbox: [169, 334, 343, 716] }),
  item('shoes', 'SHOE-01', { key: 'shoe_01', label: "Baskets menthe", rarity: 'rare', bbox: [185, 638, 328, 745] }),
  item('shoes', 'SHOE-02', { key: 'shoe_02', label: "Baskets orange", rarity: 'rare', bbox: [184, 645, 329, 742] }),
  item('shoes', 'SHOE-03', { key: 'shoe_03', label: "Baskets blanches", rarity: 'common', bbox: [193, 651, 319, 737], starter: true }),
  item('shoes', 'SHOE-04', { key: 'shoe_04', label: "Rangers", rarity: 'rare', bbox: [187, 604, 322, 738] }),
  item('shoes', 'SHOE-05', { key: 'shoe_05', label: "Baskets montantes rouges", rarity: 'common', bbox: [193, 650, 317, 740] }),
  item('shoes', 'SHOE-06', { key: 'shoe_06', label: "Claquettes", rarity: 'common', bbox: [185, 633, 324, 738] }),
  item('shoes', 'SHOE-07', { key: 'shoe_07', label: "Baskets running", rarity: 'epic', bbox: [187, 648, 323, 738], chest: true }),
  item('shoes', 'SHOE-08', { key: 'shoe_08', label: "Bottes plateformes", rarity: 'epic', bbox: [188, 611, 324, 746] }),
  item('shoes', 'SHOE-09', { key: 'shoe_09', label: "Skate", rarity: 'common', bbox: [192, 657, 320, 740], starter: true }),
  item('shoes', 'SHOE-10', { key: 'shoe_10', label: "Chaussures de basket", rarity: 'epic', bbox: [179, 639, 332, 741] }),
  item('shoes', 'SHOE-11', { key: 'shoe_11', label: "Mocassins", rarity: 'common', bbox: [192, 624, 317, 737] }),
  item('shoes', 'SHOE-12', { key: 'shoe_12', label: "Bottes de pluie", rarity: 'rare', bbox: [185, 591, 325, 738] }),
  item('shoes', 'SHOE-13', { key: 'shoe_13', label: "Baskets dégradé", rarity: 'epic', bbox: [188, 650, 324, 740] }),
  item('shoes', 'SHOE-14', { key: 'shoe_14', label: "Chaussons lapin", rarity: 'legendary', bbox: [191, 657, 325, 742] }),
  item('shoes', 'SHOE-15', { key: 'shoe_15', label: "Bottes cowboy", rarity: 'rare', bbox: [180, 570, 329, 737] }),
  item('shoes', 'SHOE-16', { key: 'shoe_16', label: "Baskets camo", rarity: 'epic', bbox: [184, 638, 325, 738] }),
  item('headwear', 'HAT-01', { key: 'hat_01', label: "Bonnet noir", rarity: 'common', bbox: [201, 24, 313, 138], hidesHair: true }),
  item('headwear', 'HAT-02', { key: 'hat_02', label: "Casquette", rarity: 'common', bbox: [204, 35, 306, 107], hidesHair: true }),
  item('headwear', 'HAT-03', { key: 'hat_03', label: "Casquette à l'envers", rarity: 'common', bbox: [205, 34, 322, 137], hidesHair: true }),
  item('headwear', 'HAT-04', { key: 'hat_04', label: "Bob", rarity: 'rare', bbox: [181, 30, 329, 145], hidesHair: true }),
  item('headwear', 'HAT-05', { key: 'hat_05', label: "Bonnet grenouille", rarity: 'epic', bbox: [200, 33, 311, 136], chest: true, hidesHair: true }),
  item('headwear', 'HAT-06', { key: 'hat_06', label: "Béret", rarity: 'rare', bbox: [182, 24, 314, 111], hidesHair: true }),
  item('headwear', 'HAT-07', { key: 'hat_07', label: "Casque audio", rarity: 'epic', bbox: [193, 35, 319, 143] }),
  item('headwear', 'HAT-08', { key: 'hat_08', label: "Bandeau", rarity: 'common', bbox: [205, 49, 306, 102] }),
  item('headwear', 'HAT-09', { key: 'hat_09', label: "Bob camo", rarity: 'rare', bbox: [182, 33, 329, 139], hidesHair: true }),
  item('headwear', 'HAT-10', { key: 'hat_10', label: "Chapeau de cowboy", rarity: 'epic', bbox: [171, 22, 344, 113], hidesHair: true }),
  item('headwear', 'HAT-11', { key: 'hat_11', label: "Capuche oreilles de chat", rarity: 'epic', bbox: [187, 30, 326, 197], hidesHair: true }),
  item('headwear', 'HAT-12', { key: 'hat_12', label: "Couronne", rarity: 'mythic', bbox: [194, 17, 254, 73], vip: true, forSale: false }),
  item('headwear', 'HAT-13', { key: 'hat_13', label: "Visière", rarity: 'common', bbox: [208, 51, 307, 126] }),
  item('headwear', 'HAT-14', { key: 'hat_14', label: "Bonnet à pompon", rarity: 'rare', bbox: [198, 6, 314, 123], hidesHair: true }),
  item('ears', 'EAR-01', { key: 'ear_01', label: "Créoles dorées", rarity: 'rare', bbox: [209, 128, 298, 145] }),
  item('ears', 'EAR-02', { key: 'ear_02', label: "Clous argent", rarity: 'common', bbox: [200, 108, 309, 135] }),
  item('ears', 'EAR-03', { key: 'ear_03', label: "Pendentifs étoiles", rarity: 'epic', bbox: [202, 107, 309, 156] }),
  item('ears', 'EAR-04', { key: 'ear_04', label: "Croix noires", rarity: 'rare', bbox: [205, 107, 309, 150] }),
  item('ears', 'EAR-05', { key: 'ear_05', label: "Perles", rarity: 'common', bbox: [209, 125, 301, 140] }),
  item('ears', 'EAR-06', { key: 'ear_06', label: "Écouteurs", rarity: 'common', bbox: [205, 112, 306, 138] }),
  item('ears', 'EAR-07', { key: 'ear_07', label: "Piercings multiples", rarity: 'rare', bbox: [200, 107, 310, 138] }),
  item('ears', 'EAR-08', { key: 'ear_08', label: "Pendentifs vinyle", rarity: 'legendary', bbox: [204, 124, 308, 163], chest: true }),
  item('neck', 'NECK-01', { key: 'neck_01', label: "Chaîne argent", rarity: 'rare', bbox: [222, 160, 290, 231] }),
  item('neck', 'NECK-02', { key: 'neck_02', label: "Ras-du-cou", rarity: 'common', bbox: [236, 150, 276, 186] }),
  item('neck', 'NECK-03', { key: 'neck_03', label: "Casque au cou", rarity: 'epic', bbox: [203, 148, 314, 238] }),
  item('neck', 'NECK-04', { key: 'neck_04', label: "Plaque militaire", rarity: 'common', bbox: [233, 165, 280, 495] }),
  item('neck', 'NECK-05', { key: 'neck_05', label: "Bandana", rarity: 'common', bbox: [212, 145, 320, 237] }),
  item('neck', 'NECK-06', { key: 'neck_06', label: "Écharpe", rarity: 'rare', bbox: [191, 142, 321, 378] }),
  item('neck', 'NECK-07', { key: 'neck_07', label: "Chaîne dorée", rarity: 'mythic', bbox: [222, 161, 289, 231], vip: true, forSale: false }),
  item('neck', 'NECK-08', { key: 'neck_08', label: "Collier perles", rarity: 'rare', bbox: [194, 158, 286, 202] }),
  item('neck', 'NECK-09', { key: 'neck_09', label: "Pendentif note", rarity: 'epic', bbox: [233, 154, 281, 237], chest: true }),
  item('neck', 'NECK-10', { key: 'neck_10', label: "Cordon badge", rarity: 'rare', bbox: [230, 162, 280, 323] }),
  item('face', 'FACE-01', { key: 'face_01', label: "Lunettes rondes", rarity: 'common', bbox: [207, 98, 303, 134] }),
  item('face', 'FACE-02', { key: 'face_02', label: "Lunettes de soleil", rarity: 'rare', bbox: [207, 100, 304, 135] }),
  item('face', 'FACE-03', { key: 'face_03', label: "Lunettes futuristes", rarity: 'mythic', bbox: [207, 83, 304, 129], vip: true, forSale: false }),
  item('face', 'FACE-04', { key: 'face_04', label: "Pansement", rarity: 'common', bbox: [265, 124, 291, 145] }),
  item('face', 'FACE-05', { key: 'face_05', label: "Lunettes cœur", rarity: 'epic', bbox: [203, 89, 309, 135] }),
  item('face', 'FACE-06', { key: 'face_06', label: "Masque", rarity: 'rare', bbox: [209, 105, 302, 159] }),
];

export function findAvatarItem(key: string | null | undefined): AvatarCosmetic | null {
  return (key && AVATAR_ITEMS.find((i) => i.key === key)) || null;
}

export function avatarItemsOf(layer: AvatarLayer): AvatarCosmetic[] {
  return AVATAR_ITEMS.filter((i) => i.layer === layer);
}

/** Avatar d'un joueur : une pièce par couche (null : couche vide, pour les couches facultatives). */
export interface AvatarConfig {
  body: string;
  hair: string;
  /** Index dans HAIR_PALETTES. */
  hairColor: number;
  top: string;
  bottom: string;
  shoes: string;
  headwear: string | null;
  ears: string | null;
  neck: string | null;
  face: string | null;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  body: 'skin_2',
  hair: 'hair_01',
  hairColor: 1,
  top: 'top_05',
  bottom: 'bot_01',
  shoes: 'shoe_03',
  headwear: null,
  ears: null,
  neck: null,
  face: null,
};

const key = z.string().regex(/^[a-z0-9_]{1,40}$/);
export const avatarConfigSchema = z
  .object({
    body: key,
    hair: key,
    hairColor: z.number().int().min(0).max(HAIR_PALETTES.length - 1),
    top: key,
    bottom: key,
    shoes: key,
    headwear: key.nullable(),
    ears: key.nullable(),
    neck: key.nullable(),
    face: key.nullable(),
  })
  .strict();

/** Chaque pièce existe et est dans la bonne couche. */
export function isValidAvatar(c: AvatarConfig): boolean {
  return AVATAR_LAYERS.every((layer) => {
    const k = c[layer];
    if (k === null) return OPTIONAL_LAYERS.includes(layer);
    return findAvatarItem(k)?.layer === layer;
  });
}

/**
 * Lit un avatar enregistré : la version illustrée, ou l'ancien avatar dessiné en SVG (avant le
 * 03/12/2026), converti pièce par pièce (legacy.ts). null si rien d'utilisable.
 */
export function readAvatar(raw: unknown): AvatarConfig | null {
  const v2 = avatarConfigSchema.safeParse(raw);
  if (v2.success) return isValidAvatar(v2.data) ? v2.data : null;
  const old = raw as Partial<LegacyAvatarConfig> | null;
  if (old && typeof old === 'object' && typeof old.outfit === 'string') {
    const cfg = legacyToAvatar(old as LegacyAvatarConfig);
    return isValidAvatar(cfg) ? cfg : null;
  }
  return null;
}

/**
 * Remplace les pièces non possédées par celles de l'avatar par défaut (ou rien pour une couche
 * facultative) : ex. une pièce VIP après la fin du statut.
 */
export function ownedAvatar(c: AvatarConfig, owns: (id: string) => boolean): AvatarConfig {
  const out = { ...c };
  for (const layer of AVATAR_LAYERS) {
    const k = c[layer];
    if (k === null) continue;
    const it = findAvatarItem(k);
    if (it && it.layer === layer && (it.starter || owns(`avatar:${k}`))) continue;
    (out as Record<AvatarLayer, string | null>)[layer] = OPTIONAL_LAYERS.includes(layer) ? null : DEFAULT_AVATAR[layer];
  }
  return out;
}

/** Les clés de pièces portées (pour vérifier la possession). */
export function avatarKeys(c: AvatarConfig): string[] {
  return AVATAR_LAYERS.map((l) => c[l]).filter((k): k is string => !!k);
}

/**
 * Code compact d'un avatar (adresse de son image) : « 2 » puis 10 champs séparés par des points,
 * « - » si vide. Les anciens codes (8 champs, avant le 03/12/2026) restent lisibles.
 */
export function encodeAvatar(c: AvatarConfig): string {
  return ['2', c.body, c.hair, String(c.hairColor), c.top, c.bottom, c.shoes, c.headwear ?? '-', c.ears ?? '-', c.neck ?? '-', c.face ?? '-'].join('.');
}

export function decodeAvatar(code: string): AvatarConfig | null {
  if (code.length > 220) return null;
  const parts = code.split('.');
  const opt = (s: string) => (s === '-' ? null : s);
  const num = (s: string) => (/^\d{1,2}$/.test(s) ? Number(s) : -1);
  if (parts.length === 11 && parts[0] === '2') {
    const [, body, hair, color, top, bottom, shoes, headwear, ears, neck, face] = parts as string[];
    return readAvatar({ body, hair, hairColor: num(color!), top, bottom, shoes, headwear: opt(headwear!), ears: opt(ears!), neck: opt(neck!), face: opt(face!) });
  }
  if (parts.length === 8) {
    const [body, face, hair, color, outfit, jewelry, glasses, headwear] = parts as string[];
    const old: LegacyAvatarConfig = { body: body!, face: face!, hair: hair!, hairColor: num(color!), outfit: outfit!, jewelry: opt(jewelry!), glasses: opt(glasses!), headwear: opt(headwear!) };
    const known = (k: string | null) => k === null || LEGACY_AVATAR_KEYS.has(k);
    if (old.hairColor < 0 || ![old.body, old.face, old.hair, old.outfit, old.jewelry, old.glasses, old.headwear].every(known)) return null;
    return readAvatar(old);
  }
  return null;
}

/** Avatar par défaut différent pour chaque invité (tiré de son identifiant), parmi les pièces offertes. */
export function seededAvatar(seed: string): AvatarConfig {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0;
  const pick = <T>(list: readonly T[], salt: number): T => list[(Math.imul(h ^ Math.imul(salt, 0x9e3779b9), 2654435761) >>> 0) % list.length]!;
  const starters = (layer: AvatarLayer) => AVATAR_ITEMS.filter((i) => i.layer === layer && i.starter).map((i) => i.key);
  return {
    body: pick(starters('body'), 1),
    hair: pick(starters('hair'), 5),
    hairColor: pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 7),
    top: pick(starters('top'), 9),
    bottom: pick(starters('bottom'), 11),
    shoes: pick(starters('shoes'), 13),
    headwear: null,
    ears: null,
    neck: null,
    face: null,
  };
}

/** Adresse de l'image d'un avatar (composée par le serveur). head : tête et épaules ; full : en pied. */
export function avatarUrl(c: AvatarConfig, crop: 'head' | 'full' = 'head'): string {
  return `/api/avatar/${encodeAvatar(c)}.webp${crop === 'full' ? '?crop=full' : ''}`;
}

/** Image de profil : la photo, ou l'avatar (au choix du joueur, et toujours quand il n'a pas de photo). */
export const PICTURE_MODES = ['photo', 'avatar'] as const;
export type PictureMode = (typeof PICTURE_MODES)[number];

export const avatarUpdateSchema = z
  .object({
    avatar: avatarConfigSchema.optional(),
    picture: z.enum(PICTURE_MODES).optional(),
  })
  .strict();
export type AvatarUpdate = z.infer<typeof avatarUpdateSchema>;

/** GET /api/account/avatar */
export interface AvatarState {
  avatar: AvatarConfig;
  picture: PictureMode;
  hasPhoto: boolean;
}
