import type { PrivatePlayerState, PublicRoomState } from './dto.js';
import type { PlaybackEvent } from './gameDto.js';

/** Événements serveur → client. */
export interface ServerToClientEvents {
  'room.state': (state: PublicRoomState) => void;
  'player.private': (state: PrivatePlayerState) => void;
  'session.revoked': (payload: { reason: 'EXCLUDED' | 'ROOM_CLOSED' }) => void;
}

/** Événements client → serveur (avec accusé de réception). */
export interface ClientToServerEvents {
  'room.close_registration': (ack: (res: AckResponse) => void) => void;
  /** Lecteur du MDJ : début, fin ou erreur de lecture de l'extrait. */
  'game.playback': (event: PlaybackEvent, ack: (res: AckResponse) => void) => void;
}

export type AckResponse = { ok: true } | { ok: false; error: string; message: string };
