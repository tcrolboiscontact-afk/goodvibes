import type { PrivatePlayerState, PublicRoomState } from './dto.js';

/** Événements serveur → client. */
export interface ServerToClientEvents {
  'room.state': (state: PublicRoomState) => void;
  'player.private': (state: PrivatePlayerState) => void;
  'session.revoked': (payload: { reason: 'EXCLUDED' | 'ROOM_CLOSED' }) => void;
}

/** Événements client → serveur (avec accusé de réception). */
export interface ClientToServerEvents {
  'room.close_registration': (ack: (res: AckResponse) => void) => void;
}

export type AckResponse = { ok: true } | { ok: false; error: string; message: string };
