import { z } from 'zod';
import type { CompositionItem } from '../cosmetics.js';
import type { Amounts } from '../shop/economy.js';
import type { CardRarity } from './rarity.js';
import { ONLINE_RULES } from './rules.js';

/** Carte découverte (morceau révélé). */
export interface CardView {
  trackId: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  genre: string | null;
  releaseYear: number | null;
  rarity: CardRarity;
  /** Popularité Deezer (0 à 1 000 000), null si inconnue. */
  popularity: number | null;
  /** Lien Apple Music du morceau. */
  appleMusicUrl: string | null;
}

/** Carte possédée dans la collection. */
export interface OwnedCard extends CardView {
  /** Exemplaires possédés (multiplicateur affiché au-delà de 1). */
  count: number;
  firstFoundAt: string;
}

/** Morceau non découvert d'une collection : silhouette, sans indice utile au blindtest. */
export interface HiddenCard {
  /** Position dans la collection (pas l'identifiant du morceau). */
  slot: number;
  rarity: CardRarity;
}

export type CollectionKind = 'artist' | 'album' | 'theme' | 'genre';

export interface CollectionSummary {
  key: string;
  kind: CollectionKind;
  name: string;
  /** Précision (artiste d'un album), null sinon. */
  subtitle: string | null;
  /** Pochette ou photo d'illustration (une carte déjà découverte, sinon null). */
  coverUrl: string | null;
  total: number;
  owned: number;
  completed: boolean;
  reward: Amounts;
}

export interface CollectionDetail extends CollectionSummary {
  cards: Array<{ owned: true; card: OwnedCard } | { owned: false; card: HiddenCard }>;
}

export interface CollectionOverview {
  cards: OwnedCard[];
  totalTracks: number;
  collections: CollectionSummary[];
}

/** GET /api/online/status */
export interface OnlineStatus {
  /** Date à partir de laquelle une nouvelle partie est possible (null : tout de suite). */
  nextGameAt: string | null;
  /** Morceaux jouables dans le catalogue en ligne. */
  poolSize: number;
  poolReady: boolean;
  serverNow: string;
}

export interface OnlinePlayerView {
  userId: string;
  nickname: string;
  photoUrl: string | null;
  composition: CompositionItem[];
  connected: boolean;
  correct: number;
  /** Le joueur a trouvé le morceau en cours (sans dire quoi). */
  foundCurrent: boolean;
}

export type OnlinePhase = 'lobby' | 'intro' | 'playing' | 'reveal' | 'finished';

/** État public d'une partie en ligne : jamais le titre ni l'artiste avant la révélation. */
export interface OnlineRoomState {
  roomId: string;
  phase: OnlinePhase;
  serverNow: string;
  /** Fin de la phase en cours (départ en salle d'attente). */
  phaseEndsAt: string | null;
  /** Début de l'extrait en cours (synchronisation du son). */
  playingStartedAt: string | null;
  roundNumber: number;
  totalRounds: number;
  ranked: boolean;
  players: OnlinePlayerView[];
  /** Son du morceau en cours, puis du suivant pendant la révélation (préchargement). */
  audioUrl: string | null;
  nextAudioUrl: string | null;
  /** Morceau révélé (phase reveal seulement). */
  reveal: CardView | null;
  results: OnlineResult[] | null;
}

/** État privé du joueur. */
export interface OnlineMyState {
  userId: string;
  roundNumber: number;
  found: { by: 'title' | 'artist'; ms: number } | null;
  guessesLeft: number;
  /** Cartes gagnées pendant cette partie (dans l'ordre). */
  cards: Array<{ roundNumber: number; card: CardView; count: number; duplicateGold: number }>;
  /** Morceaux révélés non trouvés (pour mémorisation). */
  missed: Array<{ roundNumber: number; card: CardView }>;
}

export interface OnlineResult {
  userId: string;
  nickname: string;
  rank: number;
  correct: number;
  totalMs: number;
  left: boolean;
  reward: Amounts | null;
}

export type GuessResult =
  | { ok: true; correct: true; by: 'title' | 'artist'; ms: number; card: CardView; count: number; duplicateGold: number }
  | { ok: true; correct: false; guessesLeft: number }
  | { ok: false; error: string; message: string };

export const onlineGuessSchema = z.object({ text: z.string().min(1).max(ONLINE_RULES.guessMaxLength) }).strict();

export type OnlineAck = { ok: true } | { ok: false; error: string; message: string };

export interface OnlineServerToClient {
  'online.state': (state: OnlineRoomState) => void;
  'online.me': (state: OnlineMyState) => void;
  /** Fin de la recherche / déconnexion forcée (autre session, partie annulée…). */
  'online.closed': (payload: { reason: string; message: string }) => void;
}

export interface OnlineClientToServer {
  'online.search': (ack: (res: OnlineAck) => void) => void;
  'online.cancel': (ack: (res: OnlineAck) => void) => void;
  'online.guess': (payload: { text: string }, ack: (res: GuessResult) => void) => void;
}
