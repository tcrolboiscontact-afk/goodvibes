import {
  ACHIEVEMENTS,
  achievementValues,
  findNameEffect,
  findTitle,
  unlockedCosmetics,
  type AccountAchievements,
  type EquippedCosmetics,
} from '@musicover/shared';
import { and, eq, ne } from 'drizzle-orm';
import { players, rooms, userAchievements, userProfiles } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { DomainError } from '../errors.js';
import type { HistoryService } from './historyService.js';

/**
 * Succès et garde-robe (demande de Tim, 01/12/2026). Le serveur décide seul de ce qui est
 * débloqué ; le client ne peut équiper qu'un cosmétique débloqué par un succès du compte.
 */
export function createAchievementService(db: Db, history: HistoryService) {
  async function unlockedKeys(userId: string): Promise<Map<string, Date>> {
    const rows = await db.select().from(userAchievements).where(eq(userAchievements.userId, userId));
    return new Map(rows.map((r) => [r.achievementKey, r.unlockedAt]));
  }

  /** Progression de tous les succès et cosmétiques équipés. Rattrape les succès d'un historique antérieur. */
  async function overview(userId: string): Promise<AccountAchievements> {
    await history.syncAchievements(db, userId, null);
    const [records, unlocked, [profile]] = await Promise.all([
      history.loadRecords(db, userId),
      unlockedKeys(userId),
      db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1),
    ]);
    const values = achievementValues(records);
    // N'expose comme équipé que ce qui est réellement débloqué (catalogue modifié depuis, etc.).
    const owned = unlockedCosmetics([...unlocked.keys()]);
    const title = profile?.equippedTitle ?? null;
    const nameEffect = profile?.equippedNameEffect ?? null;
    return {
      achievements: ACHIEVEMENTS.map((d) => {
        const at = unlocked.get(d.key);
        return {
          key: d.key,
          // Un succès acquis reste plein, même après effacement de l'historique.
          current: at ? d.target : Math.min(values[d.key] ?? 0, d.target),
          target: d.target,
          unlockedAt: at ? at.toISOString() : null,
        };
      }),
      equipped: {
        title: title && owned.titles.includes(title) ? title : null,
        nameEffect: nameEffect && owned.nameEffects.includes(nameEffect) ? nameEffect : null,
      },
    };
  }

  /**
   * Équipe (ou retire, avec null) un titre et un effet de pseudo. Refuse un cosmétique inconnu ou
   * non débloqué. Renvoie les ROOM ouvertes où le compte joue, pour les resynchroniser.
   */
  async function equip(userId: string, wanted: EquippedCosmetics): Promise<string[]> {
    if (wanted.title !== null && !findTitle(wanted.title)) throw new DomainError('VALIDATION', 'Titre inconnu.');
    if (wanted.nameEffect !== null && !findNameEffect(wanted.nameEffect)) {
      throw new DomainError('VALIDATION', 'Effet de pseudo inconnu.');
    }
    const owned = unlockedCosmetics([...(await unlockedKeys(userId)).keys()]);
    if (wanted.title !== null && !owned.titles.includes(wanted.title)) {
      throw new DomainError('FORBIDDEN', 'Ce titre n’est pas encore débloqué.');
    }
    if (wanted.nameEffect !== null && !owned.nameEffects.includes(wanted.nameEffect)) {
      throw new DomainError('FORBIDDEN', 'Cet effet n’est pas encore débloqué.');
    }
    await db
      .update(userProfiles)
      .set({ equippedTitle: wanted.title, equippedNameEffect: wanted.nameEffect, updatedAt: new Date() })
      .where(eq(userProfiles.userId, userId));
    const open = await db
      .selectDistinct({ roomId: players.roomId })
      .from(players)
      .innerJoin(rooms, eq(rooms.id, players.roomId))
      .where(and(eq(players.userId, userId), ne(rooms.status, 'CLOSED')));
    return open.map((r) => r.roomId);
  }

  return { overview, equip };
}

export type AchievementService = ReturnType<typeof createAchievementService>;
