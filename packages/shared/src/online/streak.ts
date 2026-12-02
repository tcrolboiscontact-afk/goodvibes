import { STREAK_RULES, streakBonusPct } from './rarity.js';

/** Série de jours d'affilée en ligne (calculée par le serveur, heure de Paris). */
export interface OnlineStreak {
  /** Jours d'affilée joués, aujourd'hui compris s'il a déjà joué (0 : série perdue ou jamais commencée). */
  days: number;
  /** A déjà joué une partie en ligne aujourd'hui. */
  playedToday: boolean;
  /** Bonus de la prochaine partie (en %, sur les chances de Tube, Classique et Légende). */
  bonusPct: number;
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: STREAK_RULES.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Numéro du jour (calendrier de Paris) d'un instant. */
export function streakDayNumber(at: Date): number {
  const [y, m, d] = dayFormat.format(at).split('-').map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000);
}

/**
 * Série à partir des débuts de parties en ligne. La série continue si le joueur a joué hier ou
 * aujourd'hui ; un jour sans partie la remet à zéro. Le bonus vaut pour la prochaine partie :
 * jouée aujourd'hui, elle prolonge la série d'un jour (si ce n'est pas déjà fait).
 */
export function computeStreak(starts: readonly Date[], now: Date): OnlineStreak {
  const days = new Set(starts.map(streakDayNumber));
  const today = streakDayNumber(now);
  const playedToday = days.has(today);
  let cursor = playedToday ? today : today - 1;
  let count = 0;
  while (days.has(cursor)) {
    count++;
    cursor--;
  }
  return { days: count, playedToday, bonusPct: streakBonusPct(playedToday ? count : count + 1) };
}
