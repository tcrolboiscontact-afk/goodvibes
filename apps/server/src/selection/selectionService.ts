import { and, eq, max, sql } from 'drizzle-orm';
import type { AppleMusicCatalog } from '../apple-music/catalog.js';
import { players, rooms, songSelections } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';

/**
 * Sélection musicale privée de chaque joueur (phase SELECTION uniquement).
 * Le propriétaire d'une sélection n'est jamais exposé aux autres joueurs.
 */
export function createSelectionService(db: Db, catalog: AppleMusicCatalog) {
  async function lockSelectionRoom(tx: Pick<Db, 'select'>, roomId: string) {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
    if (room.status !== 'SELECTION') {
      throw new DomainError('INVALID_STATE', 'La sélection musicale n’est pas ouverte.');
    }
    return room;
  }

  async function addSong(roomId: string, playerId: string, catalogId: string): Promise<void> {
    // Métadonnées relues côté serveur : le client ne fournit que l'identifiant.
    const song = await catalog.getSong(catalogId);
    if (!song || !song.previewUrl) {
      throw new DomainError('SONG_UNAVAILABLE', 'Ce morceau n’a pas d’extrait disponible.');
    }
    await db.transaction(async (tx) => {
      await lockSelectionRoom(tx, roomId);
      const [player] = await tx.select().from(players).where(eq(players.id, playerId)).limit(1);
      if (!player || player.status === 'EXCLUDED') throw new DomainError('FORBIDDEN', 'Joueur inactif.');
      if (player.requiredSongCount === 0) {
        throw new DomainError('FORBIDDEN', 'L’écran principal ne choisit pas de musique.');
      }
      const own = await tx.select().from(songSelections).where(eq(songSelections.ownerPlayerId, playerId));
      if (own.some((s) => s.appleCatalogSongId === catalogId)) {
        throw new DomainError('DUPLICATE_SONG', 'Tu as déjà choisi ce morceau.');
      }
      if (own.length >= player.requiredSongCount) {
        throw new DomainError('SELECTION_FULL', 'Ta sélection est complète. Retire un morceau pour en changer.');
      }
      const [last] = await tx
        .select({ n: max(songSelections.selectionOrder) })
        .from(songSelections)
        .where(eq(songSelections.ownerPlayerId, playerId));
      await tx.insert(songSelections).values({
        roomId,
        ownerPlayerId: playerId,
        appleCatalogSongId: song.catalogId,
        title: song.title,
        artistName: song.artistName,
        albumName: song.albumName,
        artworkUrl: song.artworkUrl,
        previewDurationMs: song.previewDurationMs,
        selectionOrder: (last?.n ?? 0) + 1,
      });
      await tx
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, roomId));
    });
  }

  async function removeSong(roomId: string, playerId: string, selectionId: string): Promise<void> {
    await db.transaction(async (tx) => {
      await lockSelectionRoom(tx, roomId);
      // Filtre par propriétaire : impossible de supprimer (ou de sonder) la sélection d'un autre.
      const deleted = await tx
        .delete(songSelections)
        .where(and(eq(songSelections.id, selectionId), eq(songSelections.ownerPlayerId, playerId)))
        .returning({ id: songSelections.id });
      if (deleted.length === 0) throw new DomainError('NOT_FOUND', 'Sélection introuvable.');
      await tx
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, roomId));
    });
  }

  return { addSong, removeSong };
}

export type SelectionService = ReturnType<typeof createSelectionService>;
