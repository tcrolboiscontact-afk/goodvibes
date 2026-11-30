import { z } from 'zod';

/**
 * Bibliothèque initiale d'accessoires photo (spec : 30 à 50).
 * Rendu par emoji pour la v1 : aucun fichier à héberger. Choix réversible (voir DECISIONS.md).
 */
export interface Cosmetic {
  key: string;
  label: string;
  category: 'lunettes' | 'chapeaux' | 'visage' | 'déco' | 'fête';
  /** Code points Unicode du glyphe (évite les emoji littéraux dans le code source). */
  codePoints: number[];
}

const c = (key: string, label: string, category: Cosmetic['category'], ...codePoints: number[]): Cosmetic => ({
  key,
  label,
  category,
  codePoints,
});

export const COSMETICS: readonly Cosmetic[] = [
  c('sunglasses', 'Lunettes de soleil', 'lunettes', 0x1f576, 0xfe0f),
  c('glasses', 'Lunettes', 'lunettes', 0x1f453),
  c('goggles', 'Lunettes de plongée', 'lunettes', 0x1f97d),
  c('monocle', 'Monocle', 'lunettes', 0x1f9d0),
  c('tophat', 'Haut-de-forme', 'chapeaux', 0x1f3a9),
  c('cowboy', 'Chapeau de cowboy', 'chapeaux', 0x1f920),
  c('crown', 'Couronne', 'chapeaux', 0x1f451),
  c('partyhat', 'Chapeau de fête', 'chapeaux', 0x1f973),
  c('cap', 'Casquette', 'chapeaux', 0x1f9e2),
  c('graduation', 'Toque de diplômé', 'chapeaux', 0x1f393),
  c('helmet', 'Casque', 'chapeaux', 0x26d1, 0xfe0f),
  c('womanshat', 'Capeline', 'chapeaux', 0x1f452),
  c('mustache', 'Moustache', 'visage', 0x1f978),
  c('lips', 'Bisou', 'visage', 0x1f48b),
  c('tongue', 'Langue', 'visage', 0x1f445),
  c('nose', 'Nez', 'visage', 0x1f443),
  c('eyes', 'Yeux', 'visage', 0x1f440),
  c('clown', 'Nez de clown', 'visage', 0x1f921),
  c('mask', 'Masque', 'visage', 0x1f3ad),
  c('bow', 'Nœud', 'déco', 0x1f380),
  c('flower', 'Fleur', 'déco', 0x1f33a),
  c('star', 'Étoile', 'déco', 0x2b50),
  c('sparkles', 'Paillettes', 'déco', 0x2728),
  c('heart', 'Cœur', 'déco', 0x2764, 0xfe0f),
  c('fire', 'Flammes', 'déco', 0x1f525),
  c('lightning', 'Éclair', 'déco', 0x26a1),
  c('rainbow', 'Arc-en-ciel', 'déco', 0x1f308),
  c('butterfly', 'Papillon', 'déco', 0x1f98b),
  c('headphones', 'Casque audio', 'fête', 0x1f3a7),
  c('microphone', 'Micro', 'fête', 0x1f3a4),
  c('guitar', 'Guitare', 'fête', 0x1f3b8),
  c('note', 'Note de musique', 'fête', 0x1f3b5),
  c('notes', 'Notes de musique', 'fête', 0x1f3b6),
  c('disco', 'Boule à facettes', 'fête', 0x1faa9),
  c('confetti', 'Confettis', 'fête', 0x1f389),
  c('balloon', 'Ballon', 'fête', 0x1f388),
  c('trophy', 'Trophée', 'fête', 0x1f3c6),
  c('saxophone', 'Saxophone', 'fête', 0x1f3b7),
];

export const COSMETIC_KEYS = COSMETICS.map((x) => x.key);

export function cosmeticGlyph(key: string): string {
  const item = COSMETICS.find((x) => x.key === key);
  return item ? String.fromCodePoint(...item.codePoints) : '';
}

/** Un accessoire placé sur la photo. Coordonnées relatives (0–1) au centre de l'accessoire. */
export const compositionItemSchema = z
  .object({
    key: z.string().refine((k) => COSMETIC_KEYS.includes(k), 'Accessoire inconnu'),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    scale: z.number().min(0.1).max(3),
    rotation: z.number().min(-180).max(180),
  })
  .strict();

export const MAX_COMPOSITION_ITEMS = 8;

export const compositionBodySchema = z
  .object({ items: z.array(compositionItemSchema).max(MAX_COMPOSITION_ITEMS) })
  .strict();

export type CompositionItem = z.infer<typeof compositionItemSchema>;
