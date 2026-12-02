import { z } from 'zod';
import type { VisualBase } from '../shop/catalog.js';

/**
 * AVATAR EN COUCHES (demande de Tim, 02/12/2026) : le fichier à remplir pour ajouter un habit.
 * Mode d'emploi : docs/MA_SALLE.md, section « Ajouter un habit ».
 *
 * Chaque pièce appartient à une couche (`layer`) et utilise un dessin (`preset`) avec ses couleurs.
 * Un même dessin avec d'autres couleurs donne une nouvelle pièce, sans code.
 * Le dessin est un SVG généré (render.ts) : aucune image à télécharger, rien d'animé.
 */

export const AVATAR_LAYERS = ['body', 'face', 'hair', 'outfit', 'jewelry', 'glasses', 'headwear'] as const;
export type AvatarLayer = (typeof AVATAR_LAYERS)[number];
/** Couches qu'on peut laisser vides. */
export const OPTIONAL_LAYERS: readonly AvatarLayer[] = ['jewelry', 'glasses', 'headwear'];

export const AVATAR_LAYER_LABEL: Record<AvatarLayer, string> = {
  body: 'Peau',
  face: 'Visage',
  hair: 'Coiffure',
  outfit: 'Tenue',
  jewelry: 'Bijoux',
  glasses: 'Lunettes',
  headwear: 'Casque et chapeau',
};

/** Dessins disponibles par couche (code dans render.ts). */
export const AVATAR_PRESETS = {
  body: ['skin'],
  face: ['smile', 'grin', 'wink', 'cool', 'surprised', 'sing', 'star'],
  hair: ['short', 'long', 'curly', 'bun', 'bob', 'spiky', 'mohawk', 'ponytail', 'buzz'],
  outfit: ['tee', 'hoodie', 'band_tee', 'jacket', 'tracksuit', 'dress', 'suit', 'sequin'],
  jewelry: ['hoops', 'chain', 'pearls', 'medallion'],
  glasses: ['round', 'shades', 'heart', 'visor'],
  headwear: ['headphones', 'cap', 'beanie', 'cat_headphones', 'crown'],
} as const satisfies Record<AvatarLayer, readonly string[]>;
export type AvatarPreset<L extends AvatarLayer = AvatarLayer> = (typeof AVATAR_PRESETS)[L][number];

export interface AvatarCosmetic extends VisualBase {
  kind: 'avatar';
  layer: AvatarLayer;
  preset: string;
}

const item = (layer: AvatarLayer, r: Omit<AvatarCosmetic, 'kind' | 'layer'>): AvatarCosmetic => ({ kind: 'avatar', layer, ...r });

/** Couleurs de cheveux, au choix et gratuites. */
export const HAIR_COLORS = ['#1f1410', '#3b2314', '#6b4226', '#a0522d', '#d4a74a', '#ecdcb0', '#9ca3af', '#ef4444', '#ec4899', '#3b82f6', '#22c55e', '#a855f7'] as const;

export const AVATAR_ITEMS: readonly AvatarCosmetic[] = [
  // Peau : toutes offertes.
  ...['#f9d7c3', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'].map((c, i) =>
    item('body', { key: `skin_${i + 1}`, label: `Teinte ${i + 1}`, rarity: 'common', preset: 'skin', colors: [c], description: 'Couleur de peau', starter: true }),
  ),
  // Visages.
  item('face', { key: 'smile', label: 'Sourire', rarity: 'common', preset: 'smile', description: 'Un sourire tranquille', starter: true }),
  item('face', { key: 'grin', label: 'Grand sourire', rarity: 'common', preset: 'grin', description: 'Toutes les dents dehors', starter: true }),
  item('face', { key: 'cool', label: 'Détendu', rarity: 'common', preset: 'cool', description: 'Regard mi-clos, sourire en coin', starter: true }),
  item('face', { key: 'wink', label: 'Clin d’œil', rarity: 'rare', preset: 'wink', description: 'Complice' }),
  item('face', { key: 'surprised', label: 'Bouche bée', rarity: 'rare', preset: 'surprised', description: 'Quand la Légende tombe' }),
  item('face', { key: 'sing', label: 'En plein refrain', rarity: 'epic', preset: 'sing', description: 'Yeux fermés, il chante' }),
  item('face', { key: 'star_eyes', label: 'Étoiles plein les yeux', rarity: 'legendary', preset: 'star', colors: ['#fbbf24'], description: 'Des étoiles à la place des yeux' }),
  // Coiffures (couleur au choix).
  item('hair', { key: 'short', label: 'Courts', rarity: 'common', preset: 'short', description: 'Cheveux courts', starter: true }),
  item('hair', { key: 'long', label: 'Longs', rarity: 'common', preset: 'long', description: 'Cheveux longs', starter: true }),
  item('hair', { key: 'curly', label: 'Afro', rarity: 'common', preset: 'curly', description: 'Volume et boucles', starter: true }),
  item('hair', { key: 'buzz', label: 'Rasés', rarity: 'common', preset: 'buzz', description: 'Coupe très courte', starter: true }),
  item('hair', { key: 'bob', label: 'Carré', rarity: 'rare', preset: 'bob', description: 'Carré net avec frange' }),
  item('hair', { key: 'bun', label: 'Chignon', rarity: 'rare', preset: 'bun', description: 'Chignon haut' }),
  item('hair', { key: 'ponytail', label: 'Queue de cheval', rarity: 'rare', preset: 'ponytail', description: 'Attachés en arrière' }),
  item('hair', { key: 'spiky', label: 'En pics', rarity: 'epic', preset: 'spiky', description: 'Coiffure de rockeur' }),
  item('hair', { key: 'mohawk', label: 'Crête', rarity: 'epic', preset: 'mohawk', description: 'Crête punk' }),
  // Tenues : colors = [haut, bas, détail].
  item('outfit', { key: 'tee', label: 'T-shirt', rarity: 'common', preset: 'tee', colors: ['#7c3aed', '#1e3a8a', '#ffffff'], description: 'T-shirt et jean', starter: true }),
  item('outfit', { key: 'hoodie', label: 'Sweat à capuche', rarity: 'common', preset: 'hoodie', colors: ['#6b7280', '#111827', '#e5e7eb'], description: 'Le confort avant tout', starter: true }),
  item('outfit', { key: 'tee_red', label: 'T-shirt rouge', rarity: 'common', preset: 'tee', colors: ['#dc2626', '#27272a', '#ffffff'], description: 'T-shirt rouge et pantalon noir' }),
  item('outfit', { key: 'band_tee', label: 'T-shirt de groupe', rarity: 'rare', preset: 'band_tee', colors: ['#111111', '#1e3a8a', '#facc15'], description: 'Un éclair sur la poitrine' }),
  item('outfit', { key: 'tracksuit', label: 'Survêtement', rarity: 'rare', preset: 'tracksuit', colors: ['#0f766e', '#0f766e', '#ffffff'], description: 'Bandes blanches sur les manches' }),
  item('outfit', { key: 'jacket', label: 'Perfecto', rarity: 'epic', preset: 'jacket', colors: ['#18181b', '#27272a', '#f4f4f5'], description: 'Blouson en cuir sur t-shirt blanc' }),
  item('outfit', { key: 'dress', label: 'Robe de soirée', rarity: 'epic', preset: 'dress', colors: ['#be185d', '#be185d', '#fbcfe8'], description: 'Pour briller sur la piste' }),
  item('outfit', { key: 'suit', label: 'Costume de scène', rarity: 'legendary', preset: 'suit', colors: ['#1e1b4b', '#1e1b4b', '#fbbf24'], description: 'Costume, nœud papillon doré' }),
  // Seulement dans les coffres (étape 3, 02/12/2026).
  item('outfit', { key: 'hoodie_neon', label: 'Sweat néon', rarity: 'rare', preset: 'hoodie', colors: ['#22d3ee', '#0f172a', '#f0abfc'], description: 'Sweat fluo trouvé dans un coffre', chest: true }),
  item('outfit', { key: 'jacket_gold', label: 'Perfecto doré', rarity: 'legendary', preset: 'jacket', colors: ['#b45309', '#1c1917', '#fde68a'], description: 'Cuir doré des grands soirs, trouvé dans un coffre', chest: true }),
  // Exclusivités VIP (étape 4).
  item('outfit', { key: 'suit_diamond', label: 'Costume diamant', rarity: 'mythic', preset: 'suit', colors: ['#0c1a2b', '#0c1a2b', '#67e8f9'], description: 'Costume nuit, nœud papillon diamant, réservé aux VIP', vip: true, forSale: false }),
  item('outfit', { key: 'sequin_diamond', label: 'Combinaison glacier', rarity: 'mythic', preset: 'sequin', colors: ['#a5f3fc', '#67e8f9', '#ecfeff'], description: 'Paillettes bleu diamant, réservée aux VIP', vip: true, forSale: false }),
  item('outfit', { key: 'sequin', label: 'Combinaison disco', rarity: 'mythic', preset: 'sequin', colors: ['#fbbf24', '#f59e0b', '#fff7d6'], description: 'Paillettes dorées des pieds à la tête' }),
  // Bijoux.
  item('jewelry', { key: 'hoops', label: 'Créoles', rarity: 'common', preset: 'hoops', colors: ['#fbbf24'], description: 'Boucles d’oreilles dorées' }),
  item('jewelry', { key: 'pearls', label: 'Collier de perles', rarity: 'rare', preset: 'pearls', colors: ['#f8fafc'], description: 'Élégance classique' }),
  item('jewelry', { key: 'chain', label: 'Chaîne en or', rarity: 'rare', preset: 'chain', colors: ['#fbbf24'], description: 'Grosse chaîne de rappeur' }),
  item('jewelry', { key: 'medallion', label: 'Médaillon vinyle', rarity: 'epic', preset: 'medallion', colors: ['#fbbf24', '#111111'], description: 'Un disque d’or autour du cou' }),
  // Lunettes.
  item('jewelry', { key: 'chain_diamond', label: 'Chaîne diamant', rarity: 'legendary', preset: 'chain', colors: ['#e0f2fe'], description: 'Chaîne en diamants, réservée aux VIP', vip: true, forSale: false }),
  item('glasses', { key: 'round', label: 'Rondes', rarity: 'common', preset: 'round', colors: ['#111827'], description: 'Lunettes rondes' }),
  item('glasses', { key: 'shades', label: 'Lunettes de soleil', rarity: 'rare', preset: 'shades', colors: ['#111827'], description: 'Même la nuit' }),
  item('glasses', { key: 'heart', label: 'Cœurs', rarity: 'epic', preset: 'heart', colors: ['#ec4899'], description: 'Coup de cœur pour ce morceau' }),
  item('glasses', { key: 'visor', label: 'Visière néon', rarity: 'legendary', preset: 'visor', colors: ['#22d3ee', '#a855f7'], description: 'Visière futuriste qui dégrade' }),
  // Casques et chapeaux.
  item('headwear', { key: 'headphones', label: 'Casque audio', rarity: 'common', preset: 'headphones', colors: ['#111827', '#ef4444'], description: 'Le son au plus près' }),
  item('headwear', { key: 'cap', label: 'Casquette', rarity: 'common', preset: 'cap', colors: ['#2563eb', '#1e3a8a'], description: 'Casquette visière devant' }),
  item('headwear', { key: 'beanie', label: 'Bonnet', rarity: 'rare', preset: 'beanie', colors: ['#f97316', '#fed7aa'], description: 'Bonnet à revers' }),
  item('headwear', { key: 'cat_headphones', label: 'Casque oreilles de chat', rarity: 'epic', preset: 'cat_headphones', colors: ['#f9a8d4', '#ffffff'], description: 'Casque rose à oreilles' }),
  item('headwear', { key: 'headphones_gold', label: 'Casque en or', rarity: 'epic', preset: 'headphones', colors: ['#fbbf24', '#fff7d6'], description: 'Casque doré trouvé dans un coffre', chest: true }),
  item('headwear', { key: 'crown_diamond', label: 'Couronne diamant', rarity: 'mythic', preset: 'crown', colors: ['#e0f2fe', '#22d3ee'], description: 'Couronne d’argent sertie de diamants, réservée aux VIP', vip: true, forSale: false }),
  item('headwear', { key: 'crown', label: 'Couronne', rarity: 'legendary', preset: 'crown', colors: ['#fbbf24', '#ef4444'], description: 'Roi ou reine du blindtest' }),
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
  face: string;
  hair: string;
  /** Index dans HAIR_COLORS. */
  hairColor: number;
  outfit: string;
  jewelry: string | null;
  glasses: string | null;
  headwear: string | null;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  body: 'skin_2',
  face: 'smile',
  hair: 'short',
  hairColor: 1,
  outfit: 'tee',
  jewelry: null,
  glasses: null,
  headwear: null,
};

const key = z.string().regex(/^[a-z0-9_]{1,40}$/);
export const avatarConfigSchema = z
  .object({
    body: key,
    face: key,
    hair: key,
    hairColor: z.number().int().min(0).max(HAIR_COLORS.length - 1),
    outfit: key,
    jewelry: key.nullable(),
    glasses: key.nullable(),
    headwear: key.nullable(),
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
 * Remplace les pièces non possédées par celles de l'avatar par défaut (ou rien pour une couche
 * facultative) : ex. une tenue VIP après la fin du statut.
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

/** Code compact d'un avatar (adresse de son image) : 8 champs séparés par des points, « - » si vide. */
export function encodeAvatar(c: AvatarConfig): string {
  return [c.body, c.face, c.hair, String(c.hairColor), c.outfit, c.jewelry ?? '-', c.glasses ?? '-', c.headwear ?? '-'].join('.');
}

export function decodeAvatar(code: string): AvatarConfig | null {
  const parts = code.split('.');
  if (parts.length !== 8) return null;
  const [body, face, hair, color, outfit, jewelry, glasses, headwear] = parts as [string, string, string, string, string, string, string, string];
  const parsed = avatarConfigSchema.safeParse({
    body,
    face,
    hair,
    hairColor: /^\d{1,2}$/.test(color) ? Number(color) : -1,
    outfit,
    jewelry: jewelry === '-' ? null : jewelry,
    glasses: glasses === '-' ? null : glasses,
    headwear: headwear === '-' ? null : headwear,
  });
  return parsed.success && isValidAvatar(parsed.data) ? parsed.data : null;
}

/** Avatar par défaut différent pour chaque invité (tiré de son identifiant), parmi les pièces offertes. */
export function seededAvatar(seed: string): AvatarConfig {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0;
  const pick = <T>(list: readonly T[], salt: number): T => list[(Math.imul(h ^ Math.imul(salt, 0x9e3779b9), 2654435761) >>> 0) % list.length]!;
  const starters = (layer: AvatarLayer) => AVATAR_ITEMS.filter((i) => i.layer === layer && i.starter).map((i) => i.key);
  return {
    body: pick(starters('body'), 1),
    face: pick(starters('face'), 3),
    hair: pick(starters('hair'), 5),
    hairColor: pick([0, 1, 2, 3, 4, 5, 6], 7),
    outfit: pick(starters('outfit'), 9),
    jewelry: null,
    glasses: null,
    headwear: null,
  };
}

/** Adresse de l'image d'un avatar. head : tête et épaules (pastille ronde) ; full : en pied (Ma salle). */
export function avatarUrl(c: AvatarConfig, crop: 'head' | 'full' = 'head'): string {
  return `/api/avatar/${encodeAvatar(c)}.svg${crop === 'full' ? '?crop=full' : ''}`;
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
