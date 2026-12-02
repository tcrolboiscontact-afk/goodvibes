import { streakDayNumber, VIP_RULES, type VipPerkKey } from '@musicover/shared';
import { and, desc, eq } from 'drizzle-orm';
import { vipPerkUses } from '../db/schema.js';
import type { Db } from '../db/types.js';

const monthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' });

/** Jour (calendrier de Paris) et mois (« 2026-12 ») d'un instant, pour les avantages « 1 par jour / par mois ». */
export const parisDayKey = (at: Date) => `d${streakDayNumber(at)}`;
export const parisMonthKey = (at: Date) => monthFormat.format(at).slice(0, 7);

/**
 * Avantages VIP à usage limité (demandes de Tim, 02/12/2026) : partie bonus toutes les 24 h,
 * partie au style choisi une fois par jour, carte offerte une fois par mois. Le serveur seul
 * décide et enregistre l'usage (unique par période).
 */
export function createVipPerks(db: Db, now: () => Date = () => new Date()) {
  /** Partie bonus du jour : null si disponible, sinon la date où elle le redevient. */
  async function dailyGameReadyAt(userId: string): Promise<Date | null> {
    const [row] = await db
      .select({ at: vipPerkUses.usedAt })
      .from(vipPerkUses)
      .where(and(eq(vipPerkUses.userId, userId), eq(vipPerkUses.perk, 'daily_game')))
      .orderBy(desc(vipPerkUses.usedAt))
      .limit(1);
    if (!row) return null;
    const ready = new Date(row.at.getTime() + VIP_RULES.dailyBonusGameMs);
    return ready.getTime() > now().getTime() ? ready : null;
  }

  async function usedInPeriod(userId: string, perk: VipPerkKey, period: string): Promise<boolean> {
    const [row] = await db
      .select({ id: vipPerkUses.id })
      .from(vipPerkUses)
      .where(and(eq(vipPerkUses.userId, userId), eq(vipPerkUses.perk, perk), eq(vipPerkUses.period, period)))
      .limit(1);
    return !!row;
  }

  const styleGameAvailable = async (userId: string) => !(await usedInPeriod(userId, 'style_game', parisDayKey(now())));
  const monthlyCardAvailable = async (userId: string) => !(await usedInPeriod(userId, 'monthly_card', parisMonthKey(now())));

  /** Enregistre un usage. false : déjà utilisé sur la période (deux demandes simultanées). */
  async function use(userId: string, perk: VipPerkKey, ref: string): Promise<boolean> {
    const at = now();
    const period = perk === 'style_game' ? parisDayKey(at) : perk === 'monthly_card' ? parisMonthKey(at) : null;
    if (perk === 'daily_game' && (await dailyGameReadyAt(userId))) return false;
    const rows = await db.insert(vipPerkUses).values({ userId, perk, period, ref: ref.slice(0, 140), usedAt: at }).onConflictDoNothing().returning({ id: vipPerkUses.id });
    return rows.length > 0;
  }

  /** Annule un usage (carte offerte qui n'a pas pu être versée). */
  async function cancel(userId: string, perk: VipPerkKey, ref: string): Promise<void> {
    await db.delete(vipPerkUses).where(and(eq(vipPerkUses.userId, userId), eq(vipPerkUses.perk, perk), eq(vipPerkUses.ref, ref.slice(0, 140))));
  }

  return { dailyGameReadyAt, styleGameAvailable, monthlyCardAvailable, use, cancel };
}

export type VipPerks = ReturnType<typeof createVipPerks>;
