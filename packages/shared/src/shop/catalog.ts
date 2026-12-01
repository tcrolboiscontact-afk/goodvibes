import type { Price, Rarity } from './types.js';

/**
 * CATALOGUE DES COSMÉTIQUES VISUELS : le fichier à remplir pour en ajouter.
 * Mode d'emploi complet (formats d'image, tailles, dossiers) : docs/COSMETIQUES.md.
 *
 * Chaque ligne décrit un cosmétique :
 * - `key` : identifiant unique dans sa catégorie (minuscules, chiffres, « _ », 40 caractères max).
 *   Ne jamais renommer une clé déjà en ligne : les joueurs qui la possèdent la perdraient.
 * - `preset` : rendu prédéfini (liste par catégorie ci-dessous). `image` affiche le fichier `asset`.
 * - `colors` : couleurs CSS utilisées par le preset (dégradés, anneaux, particules).
 * - `asset` : image dans apps/web/public/cosmetics/ (ex. 'banners/plage.webp').
 * - `glyph` : emoji en code points Unicode (emotes, particules), pas d'emoji littéral dans le code.
 * - `forSale: false` : exclusivité (ne s'obtient pas en boutique). Les récompenses de succès sont
 *   exclusives automatiquement.
 * - `price` : prix particulier. Par défaut, celui de la rareté (economy.ts).
 */

export const BANNER_PRESETS = ['gradient', 'image', 'waves', 'checker', 'equalizer', 'synthwave', 'aurora', 'galaxy'] as const;
export const FRAME_PRESETS = ['ring', 'spin', 'image', 'vinyl', 'pulse', 'flames', 'orbit', 'diamond'] as const;
export const PODIUM_PRESETS = ['confetti', 'rain', 'balloons', 'fireworks', 'lightning', 'supernova'] as const;
export const EMOTE_PRESETS = ['pop', 'bounce', 'spin', 'shake', 'drop', 'launch', 'disco', 'burst'] as const;

export type BannerPreset = (typeof BANNER_PRESETS)[number];
export type FramePreset = (typeof FRAME_PRESETS)[number];
export type PodiumPreset = (typeof PODIUM_PRESETS)[number];
export type EmotePreset = (typeof EMOTE_PRESETS)[number];

interface VisualBase {
  key: string;
  label: string;
  rarity: Rarity;
  description: string;
  colors?: string[];
  asset?: string;
  glyph?: number[];
  forSale?: boolean;
  /** Caché : n'apparaît qu'à ceux qui le possèdent. */
  hidden?: boolean;
  price?: Price;
}

export interface BannerCosmetic extends VisualBase {
  kind: 'banner';
  preset: BannerPreset;
}
export interface FrameCosmetic extends VisualBase {
  kind: 'frame';
  preset: FramePreset;
}
export interface PodiumCosmetic extends VisualBase {
  kind: 'podium';
  preset: PodiumPreset;
}
export interface EmoteCosmetic extends VisualBase {
  kind: 'emote';
  preset: EmotePreset;
  /** Une emote a toujours un glyphe (repli si l'image ne charge pas). */
  glyph: number[];
}

export type VisualCosmetic = BannerCosmetic | FrameCosmetic | PodiumCosmetic | EmoteCosmetic;

type Row<T> = Omit<T, 'kind'>;
const banner = (r: Row<BannerCosmetic>): BannerCosmetic => ({ kind: 'banner', ...r });
const frame = (r: Row<FrameCosmetic>): FrameCosmetic => ({ kind: 'frame', ...r });
const podium = (r: Row<PodiumCosmetic>): PodiumCosmetic => ({ kind: 'podium', ...r });
const emote = (r: Row<EmoteCosmetic>): EmoteCosmetic => ({ kind: 'emote', ...r });

/** Bannières : derrière ta ligne au salon d'attente et dans les classements. */
export const BANNERS: readonly BannerCosmetic[] = [
  banner({ key: 'dusk', label: 'Crépuscule', rarity: 'common', preset: 'gradient', colors: ['#f97316', '#db2777', '#6d28d9'], description: 'Dégradé orange, rose et violet' }),
  banner({ key: 'lagoon', label: 'Lagon', rarity: 'common', preset: 'gradient', colors: ['#0ea5e9', '#14b8a6', '#22c55e'], description: 'Dégradé bleu turquoise' }),
  banner({ key: 'night_drive', label: 'Virée nocturne', rarity: 'common', preset: 'gradient', colors: ['#1e1b4b', '#4338ca', '#0f172a'], description: 'Bleu nuit profond' }),
  banner({ key: 'soundwave', label: 'Onde sonore', rarity: 'rare', preset: 'waves', colors: ['#0f172a', '#38bdf8', '#818cf8'], description: 'Des ondes qui défilent' }),
  banner({ key: 'disco_floor', label: 'Piste de danse', rarity: 'rare', preset: 'checker', colors: ['#7c3aed', '#ec4899', '#facc15'], description: 'Damier lumineux qui clignote' }),
  banner({ key: 'equalizer', label: 'Égaliseur', rarity: 'epic', preset: 'equalizer', colors: ['#111827', '#22d3ee', '#a855f7'], description: 'Barres qui dansent sur le rythme' }),
  banner({ key: 'synthwave', label: 'Synthwave', rarity: 'epic', preset: 'synthwave', colors: ['#1a0533', '#ff2e97', '#ffb800'], description: 'Soleil rétro et grille qui file à l’horizon' }),
  banner({ key: 'aurora', label: 'Aurore boréale', rarity: 'legendary', preset: 'aurora', colors: ['#020617', '#22c55e', '#06b6d4', '#a855f7'], description: 'Voiles de lumière qui ondulent dans la nuit' }),
  banner({ key: 'galaxy', label: 'Galaxie', rarity: 'mythic', preset: 'galaxy', colors: ['#05010f', '#7c3aed', '#ec4899', '#38bdf8'], description: 'Nébuleuse, étoiles scintillantes et étoiles filantes' }),
  banner({ key: 'stage_lights', label: 'Scène', rarity: 'rare', preset: 'gradient', colors: ['#18181b', '#b45309', '#18181b'], description: 'Lumière chaude de scène', forSale: false }),
  banner({ key: 'legend', label: 'Légende', rarity: 'epic', preset: 'aurora', colors: ['#1c1200', '#f59e0b', '#fde68a', '#b45309'], description: 'Aurore dorée des grandes soirées', forSale: false }),
];

/** Contours de photo : autour de ta photo partout dans le jeu. */
export const FRAMES: readonly FrameCosmetic[] = [
  frame({ key: 'mint', label: 'Menthe', rarity: 'common', preset: 'ring', colors: ['#34d399', '#10b981'], description: 'Anneau vert menthe' }),
  frame({ key: 'sunset', label: 'Coucher de soleil', rarity: 'common', preset: 'ring', colors: ['#fb923c', '#e11d48'], description: 'Anneau orange et rose' }),
  frame({ key: 'vinyl', label: 'Vinyle', rarity: 'rare', preset: 'vinyl', colors: ['#27272a', '#71717a', '#ef4444'], description: 'Un disque qui tourne autour de ta photo' }),
  frame({ key: 'neon_pulse', label: 'Néon', rarity: 'rare', preset: 'pulse', colors: ['#f0abfc', '#d946ef'], description: 'Anneau néon qui respire' }),
  frame({ key: 'prism', label: 'Prisme', rarity: 'epic', preset: 'spin', colors: ['#f43f5e', '#f59e0b', '#22c55e', '#06b6d4', '#8b5cf6', '#f43f5e'], description: 'Arc-en-ciel qui tourne' }),
  frame({ key: 'flames', label: 'Brasier', rarity: 'epic', preset: 'flames', colors: ['#dc2626', '#f97316', '#facc15'], description: 'Ta photo prend feu' }),
  frame({ key: 'orbit', label: 'Orbite', rarity: 'legendary', preset: 'orbit', colors: ['#fbbf24', '#a78bfa', '#38bdf8'], description: 'Des notes en orbite autour de toi', glyph: [0x1f3b5] }),
  frame({ key: 'diamond_core', label: 'Cœur de diamant', rarity: 'mythic', preset: 'diamond', colors: ['#e0f2fe', '#67e8f9', '#a78bfa', '#f0abfc'], description: 'Anneau de cristal, éclats en orbite et halo vivant' }),
  frame({ key: 'bronze_ring', label: 'Bronze', rarity: 'common', preset: 'ring', colors: ['#c2410c', '#78350f'], description: 'L’anneau des habitués du podium', forSale: false }),
  frame({ key: 'laurel', label: 'Lauriers', rarity: 'legendary', preset: 'spin', colors: ['#fde68a', '#f59e0b', '#b45309', '#fde68a'], description: 'Or qui tourne, réservé aux dynasties', forSale: false }),
];

/** Animations de podium : jouées en plein écran quand tu es champion. */
export const PODIUMS: readonly PodiumCosmetic[] = [
  podium({ key: 'pastel_confetti', label: 'Confettis pastel', rarity: 'common', preset: 'confetti', colors: ['#fbcfe8', '#bae6fd', '#bbf7d0', '#fef08a'], description: 'Pluie de confettis tout doux' }),
  podium({ key: 'balloons', label: 'Lâcher de ballons', rarity: 'rare', preset: 'balloons', colors: ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7'], description: 'Des ballons s’envolent derrière toi' }),
  podium({ key: 'note_rain', label: 'Pluie de notes', rarity: 'rare', preset: 'rain', glyph: [0x1f3b6], description: 'Il pleut de la musique' }),
  podium({ key: 'golden_rain', label: 'Disques d’or', rarity: 'epic', preset: 'rain', glyph: [0x1f4bf], colors: ['#fbbf24'], description: 'Une averse de disques d’or' }),
  podium({ key: 'fireworks', label: 'Feu d’artifice', rarity: 'epic', preset: 'fireworks', colors: ['#f43f5e', '#fbbf24', '#22d3ee', '#a78bfa', '#4ade80'], description: 'Bouquet final dans le ciel' }),
  podium({ key: 'thunder', label: 'Orage', rarity: 'legendary', preset: 'lightning', colors: ['#e0f2fe', '#7dd3fc', '#6366f1'], description: 'Éclairs, flash et tonnerre visuel' }),
  podium({ key: 'supernova', label: 'Supernova', rarity: 'mythic', preset: 'supernova', colors: ['#ffffff', '#67e8f9', '#a78bfa', '#f0abfc', '#fde68a'], description: 'Onde de choc, rayons cosmiques et pluie de diamants' }),
  podium({ key: 'stadium', label: 'Stade plein', rarity: 'epic', preset: 'fireworks', colors: ['#ffffff', '#fbbf24', '#f97316'], description: 'Le feu d’artifice des très grandes tablées', forSale: false }),
];

/** Emotes : s'ajoutent au bouton « Réagir » pendant les parties. */
export const SHOP_EMOTES: readonly EmoteCosmetic[] = [
  emote({ key: 'cool', label: 'Trop classe', rarity: 'common', preset: 'pop', glyph: [0x1f60e], description: 'Lunettes de soleil, attitude' }),
  emote({ key: 'party', label: 'Fiesta', rarity: 'common', preset: 'bounce', glyph: [0x1f973], description: 'Ça fait la fête' }),
  emote({ key: 'skull', label: 'Je suis mort', rarity: 'rare', preset: 'shake', glyph: [0x1f480], description: 'Tellement drôle que tu y es resté' }),
  emote({ key: 'goat', label: 'Le GOAT', rarity: 'rare', preset: 'bounce', glyph: [0x1f410], description: 'Le meilleur de tous les temps' }),
  emote({ key: 'mic_drop', label: 'Mic drop', rarity: 'epic', preset: 'drop', glyph: [0x1f3a4], description: 'Le micro tombe. Fin du débat.' }),
  emote({ key: 'rocket', label: 'Décollage', rarity: 'epic', preset: 'launch', glyph: [0x1f680], description: 'Ça part en fusée' }),
  emote({ key: 'disco_ball', label: 'Boule à facettes', rarity: 'legendary', preset: 'disco', glyph: [0x1faa9], description: 'Tourne et projette des éclats de lumière' }),
  emote({ key: 'diamond', label: 'Diamant', rarity: 'mythic', preset: 'burst', glyph: [0x1f48e], description: 'Explosion d’éclats de diamant' }),
  emote({ key: 'detective', label: 'Démasqué', rarity: 'rare', preset: 'pop', glyph: [0x1f575, 0xfe0f], description: 'Je sais que c’est toi', forSale: false }),
];
