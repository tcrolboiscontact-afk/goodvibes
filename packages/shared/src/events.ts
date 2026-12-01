import type { PrivatePlayerState, PublicRoomState } from './dto.js';
import type { EmoteConfig, EmoteSend, EmoteShown, EmoteToggle } from './emotes.js';
import type { PlaybackEvent } from './gameDto.js';

/** Événements serveur → client. */
export interface ServerToClientEvents {
  'room.state': (state: PublicRoomState) => void;
  'player.private': (state: PrivatePlayerState) => void;
  'session.revoked': (payload: { reason: 'EXCLUDED' | 'ROOM_CLOSED' }) => void;
  /** Emote d'un joueur, relayée à toute la ROOM (éphémère). */
  'emote.shown': (emote: EmoteShown) => void;
  /** Emotes activées ou coupées par le MDJ (envoyé à la connexion et à chaque changement). */
  'emote.config': (config: EmoteConfig) => void;
}

/** Événements client → serveur (avec accusé de réception). */
export interface ClientToServerEvents {
  'room.close_registration': (ack: (res: AckResponse) => void) => void;
  /** Lecteur du MDJ : début, fin ou erreur de lecture de l'extrait. */
  'game.playback': (event: PlaybackEvent, ack: (res: AckResponse) => void) => void;
  /** Envoi d'une emote (limité en débit côté serveur). */
  'emote.send': (payload: EmoteSend, ack: (res: EmoteAck) => void) => void;
  /** MDJ : active ou coupe les emotes pour toute la ROOM. */
  'emote.toggle': (payload: EmoteToggle, ack: (res: AckResponse) => void) => void;
}

export type AckResponse = { ok: true } | { ok: false; error: string; message: string };

/** Refus d'emote : `retryAfterMs` indique quand réessayer (anti-flood). */
export type EmoteAck = { ok: true } | { ok: false; error: string; message: string; retryAfterMs?: number };
