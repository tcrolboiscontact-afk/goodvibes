import { MIN_PLAYERS, type PublicPlayer, type PublicRoomState, type RoomPreview } from '@musicover/shared';
import type { PlayerRow, RoomRow } from '../db/schema.js';

/**
 * Construction explicite des DTO publics : chaque champ exposé est listé ici.
 * Ne jamais renvoyer directement une ligne de base (reconnect_token_hash, etc.).
 */
export function toPublicPlayer(p: PlayerRow): PublicPlayer {
  return {
    id: p.id,
    nickname: p.nickname,
    isHost: p.isHost,
    connected: p.status === 'CONNECTED',
    status: p.status,
  };
}

export function toPublicRoomState(room: RoomRow, players: PlayerRow[], maxPlayers: number): PublicRoomState {
  return {
    code: room.joinCode,
    status: room.status,
    registrationOpen: room.status === 'LOBBY',
    minPlayers: MIN_PLAYERS,
    maxPlayers,
    players: players.filter((p) => p.status !== 'EXCLUDED').map(toPublicPlayer),
    version: room.version,
  };
}

export function toRoomPreview(room: RoomRow, playerCount: number): RoomPreview {
  return {
    code: room.joinCode,
    status: room.status,
    registrationOpen: room.status === 'LOBBY',
    playerCount,
  };
}
