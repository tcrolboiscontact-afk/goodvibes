import { z } from 'zod';
import { sample, type RandomInt } from './random.js';

/** VALIDÉ : modes de jeu (GAME_RULES §1). */
export const GAME_MODES = ['BASIC', 'ADULT'] as const;
export type GameMode = (typeof GAME_MODES)[number];

/** VALIDÉ : variantes +18. */
export const ADULT_VARIANTS = ['PETITE_SOIF', 'BOIS_LA_TASSE'] as const;
export type AdultVariant = (typeof ADULT_VARIANTS)[number];

/** VALIDÉ : configurations d'affichage. */
export const DISPLAY_MODES = ['PHONES', 'BOTH', 'MAIN_SCREEN'] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

/** Limite technique du nombre de musiques par joueur (le MDJ choisit librement en dessous). */
export const MAX_SONGS_PER_PLAYER = 30;

/**
 * Mode Malicieux : comment le nombre de musiques de chaque joueur est fixé (demande de Tim, 01/12/2026).
 * - BONUS : règle d'origine, `floor(N/3)` joueurs tirés ont une musique de plus.
 * - RANGE : chaque joueur reçoit un nombre tiré au sort entre `minSongsPerPlayer` et `maxSongsPerPlayer`.
 */
export const MALICIOUS_COUNT_MODES = ['BONUS', 'RANGE'] as const;
export type MaliciousCountMode = (typeof MALICIOUS_COUNT_MODES)[number];

const songCount = z.number().int().min(1).max(MAX_SONGS_PER_PLAYER);

const roomSettingsObject = z
  .object({
    songsPerPlayer: songCount,
    mode: z.enum(GAME_MODES),
    adultVariant: z.enum(ADULT_VARIANTS),
    malicious: z.boolean(),
    maliciousCount: z.enum(MALICIOUS_COUNT_MODES),
    minSongsPerPlayer: songCount,
    maxSongsPerPlayer: songCount,
    display: z.enum(DISPLAY_MODES),
  })
  .strict();

export const roomSettingsSchema = roomSettingsObject.refine((s) => s.minSongsPerPlayer <= s.maxSongsPerPlayer, {
  message: 'Le minimum de musiques doit être inférieur ou égal au maximum.',
  path: ['minSongsPerPlayer'],
});

export type RoomSettings = z.infer<typeof roomSettingsSchema>;

/** Valeurs par défaut à la création (choix réversible, voir docs/DECISIONS.md). */
export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  songsPerPlayer: 3,
  mode: 'BASIC',
  adultVariant: 'PETITE_SOIF',
  malicious: false,
  maliciousCount: 'BONUS',
  // Autour des 3 musiques par défaut, comme l'exemple de Tim (« l'un en a 2, l'autre 4 »).
  minSongsPerPlayer: 2,
  maxSongsPerPlayer: 4,
  display: 'PHONES',
};

/** Le min ≤ max est vérifié sur les réglages complets (après fusion avec l'existant), côté serveur. */
export const roomSettingsPatchSchema = roomSettingsObject.partial().strict();
export type RoomSettingsPatch = z.infer<typeof roomSettingsPatchSchema>;

/** Lecture tolérante d'un JSON stocké : complète avec les valeurs par défaut. */
export function parseStoredSettings(raw: unknown): RoomSettings {
  const merged = { ...DEFAULT_ROOM_SETTINGS, ...(typeof raw === 'object' && raw !== null ? raw : {}) };
  const parsed = roomSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_ROOM_SETTINGS;
}

/** VALIDÉ : nombre de joueurs tirés en mode Malicieux. */
export function maliciousDrawCount(playerCount: number): number {
  return Math.floor(playerCount / 3);
}

/** Le nombre de musiques de chaque joueur est-il tiré au sort entre un minimum et un maximum ? */
export function usesSongRange(settings: Pick<RoomSettings, 'malicious' | 'maliciousCount'>): boolean {
  return settings.malicious && settings.maliciousCount === 'RANGE';
}

export interface SongAllocation {
  requiredSongCount: number;
  /** Tiré au sort pour une musique bonus (mode BONUS uniquement). */
  bonus: boolean;
}

/**
 * Nombre de musiques de chaque joueur à la fermeture des inscriptions (GAME_RULES §4).
 * - Sans Malicieux : `songsPerPlayer` pour tous.
 * - Malicieux BONUS (VALIDÉ) : `floor(N/3)` joueurs tirés ont une musique de plus.
 * - Malicieux RANGE : chaque joueur reçoit un nombre uniforme dans [min, max], tiré indépendamment.
 */
export function allocateSongCounts(
  playerIds: readonly string[],
  settings: RoomSettings,
  randomInt: RandomInt,
): Map<string, SongAllocation> {
  const out = new Map<string, SongAllocation>();
  if (usesSongRange(settings)) {
    const { minSongsPerPlayer: min, maxSongsPerPlayer: max } = settings;
    for (const id of playerIds) out.set(id, { requiredSongCount: min + randomInt(max - min + 1), bonus: false });
    return out;
  }
  const drawn = new Set(settings.malicious ? sample(playerIds, maliciousDrawCount(playerIds.length), randomInt) : []);
  for (const id of playerIds) {
    out.set(id, { requiredSongCount: settings.songsPerPlayer + (drawn.has(id) ? 1 : 0), bonus: drawn.has(id) });
  }
  return out;
}

/**
 * VALIDÉ (Tim, 30/11/2026) : en double affichage (écran principal), l'appareil du MDJ est
 * seulement l'écran principal ; le MDJ ne joue pas. En mode téléphones seuls, il joue.
 */
export function hostIsPlayer(settings: Pick<RoomSettings, 'display'>): boolean {
  return settings.display === 'PHONES';
}
