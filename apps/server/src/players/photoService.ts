import { PHOTO_MAX_BYTES, sniffImageType, type CompositionItem } from '@musicover/shared';
import { and, eq, ne, sql } from 'drizzle-orm';
import { photoAssets, photoCompositionItems, players, rooms } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import { assertPreLaunch } from '../rooms/roomService.js';

/** Photos (stockées en base) et accessoires. Modifiables uniquement avant le lancement. */
export function createPhotoService(db: Db) {
  async function lockPreLaunchRoom(tx: Pick<Db, 'select'>, roomId: string) {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
    assertPreLaunch(room, 'La photo ne peut plus être modifiée.');
    return room;
  }

  /** Enregistre la photo d'un joueur. Le type réel est vérifié sur les octets, pas sur l'en-tête. */
  async function uploadPhoto(roomId: string, playerId: string, bytes: Buffer): Promise<string> {
    if (bytes.length === 0) throw new DomainError('INVALID_PHOTO', 'Photo vide.');
    if (bytes.length > PHOTO_MAX_BYTES) throw new DomainError('PAYLOAD_TOO_LARGE', 'Photo trop lourde.');
    const mimeType = sniffImageType(bytes);
    if (!mimeType) throw new DomainError('INVALID_PHOTO', 'Format d’image non reconnu (JPEG, PNG ou WebP).');

    return db.transaction(async (tx) => {
      await lockPreLaunchRoom(tx, roomId);
      const [player] = await tx.select().from(players).where(eq(players.id, playerId)).limit(1);
      if (!player) throw new DomainError('NOT_FOUND', 'Joueur introuvable.');
      const [asset] = await tx
        .insert(photoAssets)
        .values({ roomId, playerId, mimeType, sizeBytes: bytes.length, data: bytes })
        .returning({ id: photoAssets.id });
      if (!asset) throw new DomainError('INTERNAL', 'Enregistrement impossible.');
      await tx.update(players).set({ photoAssetId: asset.id }).where(eq(players.id, playerId));
      // L'ancienne photo est supprimée immédiatement.
      await tx
        .delete(photoAssets)
        .where(and(eq(photoAssets.playerId, playerId), ne(photoAssets.id, asset.id)));
      await tx
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, roomId));
      return asset.id;
    });
  }

  /** Lecture d'une photo par son identifiant (capacité non devinable), tant que la ROOM n'est pas fermée. */
  async function getPhoto(photoId: string): Promise<{ mimeType: string; data: Buffer } | null> {
    const [row] = await db
      .select({ mimeType: photoAssets.mimeType, data: photoAssets.data })
      .from(photoAssets)
      .innerJoin(rooms, eq(rooms.id, photoAssets.roomId))
      .where(and(eq(photoAssets.id, photoId), ne(rooms.status, 'CLOSED')))
      .limit(1);
    return row ?? null;
  }

  async function setComposition(roomId: string, playerId: string, items: CompositionItem[]): Promise<void> {
    await db.transaction(async (tx) => {
      await lockPreLaunchRoom(tx, roomId);
      await tx.delete(photoCompositionItems).where(eq(photoCompositionItems.playerId, playerId));
      if (items.length) {
        await tx.insert(photoCompositionItems).values(
          items.map((it, i) => ({
            playerId,
            cosmeticKey: it.key,
            positionX: it.x,
            positionY: it.y,
            scale: it.scale,
            rotation: it.rotation,
            layerOrder: i,
          })),
        );
      }
      await tx
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, lastActivityAt: new Date() })
        .where(eq(rooms.id, roomId));
    });
  }

  return { uploadPhoto, getPhoto, setComposition };
}

export type PhotoService = ReturnType<typeof createPhotoService>;
