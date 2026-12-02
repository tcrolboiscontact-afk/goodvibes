import { isVipActive, type AdminAccountLookup, type AdminVipEntry, type VipSource } from '@musicover/shared';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { adminActions, userProfiles, users } from '../db/schema.js';
import type { Db } from '../db/types.js';
import type { Tx } from './historyService.js';
import { DomainError } from '../errors.js';
import { CREATOR_FRIEND_CODES } from './creators.js';

/**
 * Administrateurs (demande de Tim, 02/12/2026) : seuls les comptes 7E09-5153 et F03B-6785 peuvent
 * donner ou retirer le statut VIP. Décidé côté serveur par le code ami ; aucun client ne peut se
 * l'attribuer. Les autres comptes ne voient même pas que l'interface existe (404).
 */
export const ADMIN_FRIEND_CODES: ReadonlySet<string> = CREATOR_FRIEND_CODES;

export async function isAdmin(db: Db, userId: string): Promise<boolean> {
  const [u] = await db.select({ code: users.friendCode }).from(users).where(eq(users.id, userId)).limit(1);
  return !!u && ADMIN_FRIEND_CODES.has(u.code);
}

/** Statut VIP actif du compte. */
export async function isVip(db: Db | Tx, userId: string, now: Date = new Date()): Promise<boolean> {
  const [p] = await db
    .select({ vipSince: userProfiles.vipSince, vipUntil: userProfiles.vipUntil })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);
  return isVipActive(p, now);
}

const normalizeCode = (code: string) => code.toUpperCase().replace(/[^0-9A-Z]/g, '');

/** Donner, retirer et lister le statut VIP. Chaque commande est journalisée (admin_actions). */
export function createVipService(db: Db, now: () => Date = () => new Date()) {
  async function accountByCode(code: string) {
    const [row] = await db
      .select({ userId: users.id, friendCode: users.friendCode, nickname: userProfiles.nickname, vipSince: userProfiles.vipSince, vipUntil: userProfiles.vipUntil, vipSource: userProfiles.vipSource })
      .from(users)
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(eq(users.friendCode, normalizeCode(code)))
      .limit(1);
    if (!row) throw new DomainError('NOT_FOUND', 'Aucun compte avec ce code ami.');
    return row;
  }

  function toLookup(row: Awaited<ReturnType<typeof accountByCode>>): AdminAccountLookup {
    const active = isVipActive(row, now());
    return {
      userId: row.userId,
      nickname: row.nickname,
      friendCode: row.friendCode,
      vip: active && row.vipSince ? { since: row.vipSince.toISOString(), until: row.vipUntil?.toISOString() ?? null, source: (row.vipSource ?? 'admin') as VipSource } : null,
    };
  }

  async function lookup(code: string): Promise<AdminAccountLookup> {
    return toLookup(await accountByCode(code));
  }

  /** VIP actifs, du plus ancien au plus récent. */
  async function list(): Promise<AdminVipEntry[]> {
    const rows = await db
      .select({ userId: users.id, friendCode: users.friendCode, nickname: userProfiles.nickname, vipSince: userProfiles.vipSince, vipUntil: userProfiles.vipUntil, vipSource: userProfiles.vipSource })
      .from(userProfiles)
      .innerJoin(users, eq(users.id, userProfiles.userId))
      .where(isNotNull(userProfiles.vipSince))
      .orderBy(asc(userProfiles.vipSince));
    const t = now();
    return rows
      .filter((r) => isVipActive(r, t))
      .map((r) => ({
        userId: r.userId,
        nickname: r.nickname,
        friendCode: r.friendCode,
        since: r.vipSince!.toISOString(),
        until: r.vipUntil?.toISOString() ?? null,
        source: (r.vipSource ?? 'admin') as VipSource,
      }));
  }

  /** Donne le statut VIP (durée en jours, ou sans fin). Remplace la date de fin d'un VIP déjà actif. */
  async function grant(adminUserId: string, code: string, days: number | null): Promise<AdminAccountLookup> {
    const row = await accountByCode(code);
    const t = now();
    const until = days ? new Date(t.getTime() + days * 86_400_000) : null;
    const since = isVipActive(row, t) && row.vipSince ? row.vipSince : t;
    await db.transaction(async (tx) => {
      await tx.update(userProfiles).set({ vipSince: since, vipUntil: until, vipSource: 'admin', updatedAt: t }).where(eq(userProfiles.userId, row.userId));
      await tx.insert(adminActions).values({ adminUserId, targetUserId: row.userId, action: 'vip_grant', detail: { days } });
    });
    return lookup(code);
  }

  async function revoke(adminUserId: string, userId: string): Promise<void> {
    const t = now();
    const done = await db.transaction(async (tx) => {
      const updated = await tx
        .update(userProfiles)
        .set({ vipSince: null, vipUntil: null, vipSource: null, updatedAt: t })
        .where(and(eq(userProfiles.userId, userId), isNotNull(userProfiles.vipSince)))
        .returning({ userId: userProfiles.userId });
      if (updated.length > 0) await tx.insert(adminActions).values({ adminUserId, targetUserId: userId, action: 'vip_revoke', detail: {} });
      return updated.length > 0;
    });
    if (!done) throw new DomainError('NOT_FOUND', 'Ce compte n’est pas VIP.');
  }

  return { lookup, list, grant, revoke };
}

export type VipService = ReturnType<typeof createVipService>;
