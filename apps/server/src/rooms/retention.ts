import { ROOM_AUTO_CLOSE_AFTER_MS, ROOM_PURGE_AFTER_CLOSE_MS } from '@musicover/shared';
import { and, eq, isNotNull, lt, ne, or, sql } from 'drizzle-orm';
import { photoAssets, roomEvents, rooms } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';

/**
 * Politique de rétention (PROPOSITION, voir OPEN_QUESTIONS.md) :
 * - fermeture automatique 24 h après la fin de partie ou 24 h d'inactivité ;
 * - photos supprimées dès la fermeture ;
 * - toutes les autres données de la ROOM supprimées 24 h après la fermeture (suppression en cascade).
 */
export function createRetentionService(db: Db, now: () => Date = () => new Date()) {
  async function closeRoomTx(roomId: string, actorPlayerId: string | null, reason: 'host' | 'auto'): Promise<boolean> {
    return db.transaction(async (tx) => {
      const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId)).limit(1).for('update');
      if (!room || room.status === 'CLOSED') return false;
      await tx
        .update(rooms)
        .set({ status: 'CLOSED', closedAt: now(), phaseDeadlineAt: null, version: sql`${rooms.version} + 1` })
        .where(eq(rooms.id, roomId));
      await tx.delete(photoAssets).where(eq(photoAssets.roomId, roomId));
      await tx.insert(roomEvents).values({ roomId, actorPlayerId, eventType: 'room.closed', payload: { reason } });
      return true;
    });
  }

  /** Commande MDJ : fermeture contrôlée de la ROOM (photos supprimées immédiatement). */
  async function closeRoom(roomId: string, actorPlayerId: string): Promise<void> {
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    if (!room) throw new DomainError('ROOM_NOT_FOUND', 'ROOM introuvable.');
    if (room.hostPlayerId !== actorPlayerId) throw new DomainError('FORBIDDEN', 'Réservé au MDJ.');
    await closeRoomTx(roomId, actorPlayerId, 'host');
  }

  /** Tâche périodique. Renvoie les ROOM fermées (pour prévenir les clients) et le nombre supprimé. */
  async function run(): Promise<{ closedRoomIds: string[]; deleted: number }> {
    const t = now().getTime();
    const closeBefore = new Date(t - ROOM_AUTO_CLOSE_AFTER_MS);
    const toClose = await db
      .select({ id: rooms.id })
      .from(rooms)
      .where(
        and(
          ne(rooms.status, 'CLOSED'),
          or(
            and(isNotNull(rooms.finishedAt), lt(rooms.finishedAt, closeBefore)),
            lt(rooms.lastActivityAt, closeBefore),
          ),
        ),
      );
    const closedRoomIds: string[] = [];
    for (const r of toClose) if (await closeRoomTx(r.id, null, 'auto')) closedRoomIds.push(r.id);

    const deleted = await db
      .delete(rooms)
      .where(and(eq(rooms.status, 'CLOSED'), lt(rooms.closedAt, new Date(t - ROOM_PURGE_AFTER_CLOSE_MS))))
      .returning({ id: rooms.id });
    return { closedRoomIds, deleted: deleted.length };
  }

  return { closeRoom, run };
}

export type RetentionService = ReturnType<typeof createRetentionService>;
