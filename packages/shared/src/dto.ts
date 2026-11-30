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
}

export interface PublicRoomState {
  code: string;
  status: RoomStatus;
  registrationOpen: boolean;
  minPlayers: number;
  maxPlayers: number;
  players: PublicPlayer[];
  version: number;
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
  joinUrl: string;
  room: PublicRoomState;
}

export interface ApiError {
  error: string;
  message: string;
}
