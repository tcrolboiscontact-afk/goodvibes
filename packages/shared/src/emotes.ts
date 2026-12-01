import { z } from 'zod';
import type { RoomStatus } from './dto.js';
import { SHOP_EMOTES } from './shop/catalog.js';

/**
 * Emotes en direct pendant la partie (demande de Tim, 01/12/2026).
 * Éphémères : rien n'est stocké en base, le serveur relaie seulement.
 * Jeu d'emotes, limites et durées : choix réversibles (voir docs/DECISIONS.md).
 */
export interface Emote {
  key: string;
  label: string;
  /** Code points Unicode du glyphe (pas d'emoji littéral dans le code source). */
  codePoints: number[];
}

const e = (key: string, label: string, ...codePoints: number[]): Emote => ({ key, label, codePoints });

export const EMOTES = [
  e('fire', 'Ça déchire', 0x1f525),
  e('laugh', 'Mort de rire', 0x1f602),
  e('wow', 'Waouh', 0x1f62e),
  e('clap', 'Bravo', 0x1f44f),
  e('love', 'J’adore', 0x2764, 0xfe0f),
  e('dance', 'Ça danse', 0x1f483),
  e('think', 'Hmm…', 0x1f914),
  e('facepalm', 'Oups', 0x1f926),
] as const satisfies readonly Emote[];

export type EmoteKey = (typeof EMOTES)[number]['key'];

export const EMOTE_KEYS = EMOTES.map((m) => m.key) as [EmoteKey, ...EmoteKey[]];

/** Emotes de base (tout le monde) et emotes de boutique (comptes qui les possèdent, voir shop/catalog.ts). */
const emoteByKey = new Map<string, Emote>([
  ...EMOTES.map((m) => [m.key, m] as const),
  ...SHOP_EMOTES.map((m) => [m.key, { key: m.key, label: m.label, codePoints: m.glyph }] as const),
]);

export function emoteGlyph(key: string): string {
  const m = emoteByKey.get(key);
  return m ? String.fromCodePoint(...m.codePoints) : '';
}

export function emoteLabel(key: string): string {
  return emoteByKey.get(key)?.label ?? key;
}

/** Emote de base, accessible à tous (invités compris). */
export function isBaseEmote(key: string): key is EmoteKey {
  return (EMOTE_KEYS as readonly string[]).includes(key);
}

export function isKnownEmote(key: string): boolean {
  return emoteByKey.has(key);
}

/** Le serveur vérifie ensuite que l'emote est de base ou possédée par le compte du joueur. */
export const emoteSendSchema = z
  .object({ emote: z.string().min(1).max(40).refine(isKnownEmote, 'Emote inconnue') })
  .strict();
export type EmoteSend = z.infer<typeof emoteSendSchema>;

export const emoteToggleSchema = z.object({ enabled: z.boolean() }).strict();
export type EmoteToggle = z.infer<typeof emoteToggleSchema>;

/** Emote relayée à toute la ROOM. */
export interface EmoteShown {
  /** Identifiant unique de diffusion (clé d'affichage côté client). */
  id: string;
  playerId: string;
  /** Emote de base ou de boutique. */
  emote: string;
}

/** Réglage en direct des emotes (coupure par le MDJ). */
export interface EmoteConfig {
  enabled: boolean;
}

/** Statuts de ROOM où une partie est affichée : seuls moments où l'on peut envoyer une emote. */
export const EMOTE_STATUSES: readonly RoomStatus[] = ['PLAYING', 'VOTING', 'REVEAL', 'INTERMISSION', 'PAUSED', 'FINISHED'];

export function emotesAllowedIn(status: RoomStatus): boolean {
  return EMOTE_STATUSES.includes(status);
}

// ---------- Anti-flood : seau à jetons ----------

export interface TokenBucketConfig {
  /** Nombre d'emotes envoyables d'affilée. */
  capacity: number;
  /** Délai pour regagner un jeton (ms). */
  refillMs: number;
}

/** Par joueur : 3 emotes d'affilée, puis 1 toutes les 1,2 s (≈ 50 / minute au maximum). */
export const EMOTE_PLAYER_LIMIT: TokenBucketConfig = { capacity: 3, refillMs: 1200 };
/** Par ROOM : plafond global pour que l'écran reste lisible même à 50 joueurs (≈ 6 / s). */
export const EMOTE_ROOM_LIMIT: TokenBucketConfig = { capacity: 12, refillMs: 150 };

export interface TokenBucket {
  tokens: number;
  /** Instant (ms) de la dernière mise à jour. */
  updatedAt: number;
}

export function fullBucket(cfg: TokenBucketConfig, now: number): TokenBucket {
  return { tokens: cfg.capacity, updatedAt: now };
}

/** Jetons disponibles à l'instant `now` (recharge continue, plafonnée). */
export function refill(bucket: TokenBucket, cfg: TokenBucketConfig, now: number): TokenBucket {
  const elapsed = Math.max(0, now - bucket.updatedAt);
  return { tokens: Math.min(cfg.capacity, bucket.tokens + elapsed / cfg.refillMs), updatedAt: Math.max(now, bucket.updatedAt) };
}

export type TakeResult = { ok: true; bucket: TokenBucket } | { ok: false; bucket: TokenBucket; retryAfterMs: number };

/** Tente de consommer un jeton. En cas de refus, indique le délai avant le prochain jeton. */
export function takeToken(bucket: TokenBucket, cfg: TokenBucketConfig, now: number): TakeResult {
  const b = refill(bucket, cfg, now);
  if (b.tokens >= 1) return { ok: true, bucket: { ...b, tokens: b.tokens - 1 } };
  return { ok: false, bucket: b, retryAfterMs: Math.ceil((1 - b.tokens) * cfg.refillMs) };
}
