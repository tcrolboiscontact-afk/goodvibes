import type { OwnSelection } from './catalog.js';
import type { CompositionItem } from './cosmetics.js';
import type { CurrentVote, HostPlayback, PhonePlayback, PublicGameState } from './gameDto.js';
import type { RoomSettings } from './settings.js';

/**
 * DTO publics échangés avec les clients. Ils sont construits explicitement côté serveur :
 * ne jamais sérialiser directement une ligne de base de données.
 */

export const ROOM_STATUSES = [
  'LOBBY',
  'SELECTION',
  'READY',
  'PLAYING',
  'VOTING',
  'REVEAL',
  'INTERMISSION',
  'PAUSED',
  'FINISHED',
  'CLOSED',
] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const PLAYER_STATUSES = ['CONNECTED', 'DISCONNECTED', 'EXCLUDED', 'LEFT'] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

export interface PublicPlayer {
  id: string;
  nickname: string;
  isHost: boolean;
  connected: boolean;
  status: PlayerStatus;
  /** URL de la photo (capacité non devinable) ou null si pas encore envoyée. */
  photoUrl: string | null;
  composition: CompositionItem[];
  /** Sélection complète (aucun nombre exposé : il révélerait le bonus Malicieux). */
  selectionComplete: boolean;
  /** Joue la partie (faux pour le MDJ en double affichage : écran principal). */
  isPlaying: boolean;
  /** Titre équipé (compte Google uniquement, voir achievements.ts), null sinon. */
  title: string | null;
  /** Effet de pseudo équipé (compte Google uniquement), null sinon. */
  nameEffect: string | null;
  /** Boutique (compte Google uniquement) : bannière, contour de photo, animation de podium. */
  banner: string | null;
  frame: string | null;
  podium: string | null;
  /** Statut VIP (logo diamant à côté du pseudo). */
  vip?: boolean;
}

export interface PublicRoomState {
  code: string;
  status: RoomStatus;
  registrationOpen: boolean;
  minPlayers: number;
  maxPlayers: number;
  settings: RoomSettings;
  /** Partie en cours ou terminée ; null avant le lancement. */
  game: PublicGameState | null;
  players: PublicPlayer[];
  version: number;
}

/** État privé d'un joueur : envoyé uniquement à ce joueur. */
export interface PrivatePlayerState {
  playerId: string;
  requiredSongCount: number;
  maliciousBonus: boolean;
  selections: OwnSelection[];
  /** Vote du joueur pour la manche en cours. */
  currentVote: CurrentVote | null;
  /** MDJ uniquement : morceau à lire sur son appareil. */
  hostPlayback: HostPlayback | null;
  /** Mode téléphones seuls, joueurs autres que le MDJ : extrait à jouer en même temps que lui. */
  phonePlayback: PhonePlayback | null;
  /** Fin de partie : succès débloqués par cette partie (compte Google uniquement). */
  newAchievements: string[];
}

/** Infos minimales renvoyées avant inscription (GET /api/rooms/:code). */
export interface RoomPreview {
  code: string;
  status: RoomStatus;
  registrationOpen: boolean;
  playerCount: number;
}

/** Réponse de création / inscription / reconnexion : la session du joueur. */
export interface SessionResponse {
  playerId: string;
  /** Jeton de reconnexion en clair : renvoyé une seule fois (création / inscription). */
  token?: string;
  /** Lien d'invitation (jamais localhost), null si aucune adresse locale détectée. */
  joinUrl: string | null;
  room: PublicRoomState;
}

export interface ApiError {
  error: string;
  message: string;
}
