import {
  MIN_PLAYERS,
  hostIsPlayer,
  parseStoredSettings,
  type CompositionItem,
  type EquippedCosmetics,
  findBanner,
  findFrame,
  findNameEffect,
  findPodium,
  findTitle,
  type OwnSelection,
  type PrivatePlayerState,
  type PublicPlayer,
  type PublicRoomState,
  type RoomPreview,
  avatarUrl,
  decodeAvatar,
  seededAvatar,
} from '@musicover/shared';
import type { CompositionItemRow, PlayerRow, RoomRow, SongSelectionRow } from '../db/schema.js';

/**
 * Construction explicite des DTO publics : chaque champ exposé est listé ici.
 * Ne jamais renvoyer directement une ligne de base (reconnect_token_hash, owner_player_id, etc.).
 */

export const photoUrl = (photoAssetId: string | null) => (photoAssetId ? `/api/photos/${photoAssetId}` : null);

export function toCompositionItems(rows: CompositionItemRow[]): CompositionItem[] {
  return [...rows]
    .sort((a, b) => a.layerOrder - b.layerOrder)
    .map((r) => ({ key: r.cosmeticKey, x: r.positionX, y: r.positionY, scale: r.scale, rotation: r.rotation }));
}

export function isSelectionComplete(player: PlayerRow, selectedCount: number): boolean {
  return player.requiredSongCount > 0 && selectedCount === player.requiredSongCount;
}

export function toPublicPlayer(
  p: PlayerRow,
  composition: CompositionItemRow[],
  selectedCount: number,
  hostPlays = true,
  cosmetics: EquippedCosmetics | null = null,
): PublicPlayer {
  return {
    id: p.id,
    nickname: p.nickname,
    isHost: p.isHost,
    connected: p.status === 'CONNECTED',
    status: p.status,
    // Sans photo : avatar du compte lié, ou avatar tiré de l'identifiant (photo facultative depuis le 02/12/2026).
    photoUrl: photoUrl(p.photoAssetId) ?? avatarUrl((p.avatarCode && decodeAvatar(p.avatarCode)) || seededAvatar(p.id)),
    composition: toCompositionItems(composition),
    selectionComplete: isSelectionComplete(p, selectedCount),
    isPlaying: hostPlays || !p.isHost,
    // Clés revalidées : une clé retirée du catalogue n'est plus diffusée.
    title: findTitle(cosmetics?.title)?.key ?? null,
    nameEffect: findNameEffect(cosmetics?.nameEffect)?.key ?? null,
    banner: findBanner(cosmetics?.banner)?.key ?? null,
    frame: findFrame(cosmetics?.frame)?.key ?? null,
    podium: findPodium(cosmetics?.podium)?.key ?? null,
    vip: !!cosmetics?.vip,
  };
}

export interface RoomSnapshot {
  room: RoomRow;
  players: PlayerRow[];
  compositions: CompositionItemRow[];
  /** Nombre de sélections par joueur (jamais exposé tel quel). */
  selectionCounts: Map<string, number>;
  /** Cosmétiques équipés (joueurs liés à un compte uniquement). */
  cosmetics?: Map<string, EquippedCosmetics>;
}

export function toPublicRoomState(s: RoomSnapshot, maxPlayers: number): PublicRoomState {
  return {
    code: s.room.joinCode,
    status: s.room.status,
    registrationOpen: s.room.status === 'LOBBY',
    minPlayers: MIN_PLAYERS,
    maxPlayers,
    settings: parseStoredSettings(s.room.settings),
    players: s.players
      .filter((p) => p.status !== 'EXCLUDED')
      .map((p) =>
        toPublicPlayer(
          p,
          s.compositions.filter((c) => c.playerId === p.id),
          s.selectionCounts.get(p.id) ?? 0,
          hostIsPlayer(parseStoredSettings(s.room.settings)),
          s.cosmetics?.get(p.id) ?? null,
        ),
      ),
    game: null,
    version: s.room.version,
  };
}

export function toOwnSelection(r: SongSelectionRow): OwnSelection {
  return {
    id: r.id,
    catalogId: r.appleCatalogSongId,
    title: r.title,
    artistName: r.artistName,
    albumName: r.albumName,
    artworkUrl: r.artworkUrl,
  };
}

export function toPrivatePlayerState(p: PlayerRow, own: SongSelectionRow[]): PrivatePlayerState {
  return {
    playerId: p.id,
    requiredSongCount: p.requiredSongCount,
    maliciousBonus: p.isMaliciousBonusSelected,
    selections: [...own].sort((a, b) => a.selectionOrder - b.selectionOrder).map(toOwnSelection),
    currentVote: null,
    hostPlayback: null,
    phonePlayback: null,
    newAchievements: [],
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
