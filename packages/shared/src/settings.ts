import { z } from 'zod';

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

export const roomSettingsSchema = z
  .object({
    songsPerPlayer: z.number().int().min(1).max(MAX_SONGS_PER_PLAYER),
    mode: z.enum(GAME_MODES),
    adultVariant: z.enum(ADULT_VARIANTS),
    malicious: z.boolean(),
    display: z.enum(DISPLAY_MODES),
  })
  .strict();

export type RoomSettings = z.infer<typeof roomSettingsSchema>;

/** Valeurs par défaut à la création (choix réversible, voir docs/DECISIONS.md). */
export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  songsPerPlayer: 3,
  mode: 'BASIC',
  adultVariant: 'PETITE_SOIF',
  malicious: false,
  display: 'PHONES',
};

export const roomSettingsPatchSchema = roomSettingsSchema.partial().strict();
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

/**
 * VALIDÉ (Tim, 30/11/2026) : en double affichage (écran principal), l'appareil du MDJ est
 * seulement l'écran principal ; le MDJ ne joue pas. En mode téléphones seuls, il joue.
 */
export function hostIsPlayer(settings: Pick<RoomSettings, 'display'>): boolean {
  return settings.display === 'PHONES';
}
