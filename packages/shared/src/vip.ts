import type { Amounts } from './shop/economy.js';

/**
 * Statut VIP (demande de Tim, 02/12/2026). Abonnement prévu à 2,99 € par mois (paiement Stripe
 * plus tard) ; pour l'instant donné ou retiré par les administrateurs seulement.
 * VALIDÉ par Tim : 3 parties en ligne par heure, manches bonus pour toute la salle (2 au plus),
 * chances de haute rareté doublées sur ces manches seulement, gains x2 en Disques d'or et x1,5 en
 * Disques de diamant, cosmétiques exclusifs (1 par catégorie au plus), logo diamant à côté du pseudo.
 * PROPOSITION : arrondi des diamants, durée de l'animation, manches bonus hors classement.
 */
export const VIP_RULES = {
  priceEurMonthly: 2.99,
  /** Parties en ligne par heure glissante. */
  onlineGamesPerHour: 3,
  goldMultiplier: 2,
  diamondMultiplier: 1.5,
  /** Une manche bonus par VIP présent au départ, au plus 2. */
  maxBonusRounds: 2,
  /** Chances de Tube, Classique et Légende multipliées sur les manches bonus. */
  bonusHighRarityBoost: 2,
  /** Animation « offert par les VIP » avant la première manche bonus. */
  bonusIntroMs: 6_000,
  /** Partie bonus : une toutes les 24 h, même quand les 3 parties de l'heure sont jouées. */
  dailyBonusGameMs: 86_400_000,
  /** Carte offerte du mois : collection possédée à ce pourcentage au moins (PROPOSITION). */
  giftMinOwnedPct: 80,
} as const;

/** Avantages à usage limité : partie bonus (24 h), partie au style choisi (1/jour), carte offerte (1/mois). */
export type VipPerkKey = 'daily_game' | 'style_game' | 'monthly_card';

/** Avantages VIP du jour, pour l'écran du mode en ligne. */
export interface VipPerksStatus {
  /** Partie bonus : null si disponible, sinon date où elle le redevient. */
  dailyGameReadyAt: string | null;
  /** Partie au style choisi encore possible aujourd'hui. */
  styleGameAvailable: boolean;
}

/** Carte offerte du mois, sur la page d'une collection (VIP seulement). */
export interface VipGiftStatus {
  /** Pas encore utilisée ce mois-ci. */
  available: boolean;
  /** Collection assez complète (et pas terminée) pour en profiter. */
  eligible: boolean;
  minOwnedPct: number;
}

/** Source du statut : donné par un administrateur, ou abonnement payé (Stripe, plus tard). */
export const VIP_SOURCES = ['admin', 'stripe'] as const;
export type VipSource = (typeof VIP_SOURCES)[number];

/** VIP actif : statut donné et pas encore expiré (pas de date de fin = sans limite). */
export function isVipActive(v: { vipSince: Date | null; vipUntil: Date | null } | null | undefined, now: Date = new Date()): boolean {
  if (!v?.vipSince) return false;
  return !v.vipUntil || v.vipUntil.getTime() > now.getTime();
}

/** Gain d'un VIP : x2 en or, x1,5 en diamant arrondi au plus proche (1 → 2, 2 → 3, 4 → 6). */
export function vipAmounts(a: Amounts): Amounts {
  return { gold: Math.round(a.gold * VIP_RULES.goldMultiplier), diamond: Math.round(a.diamond * VIP_RULES.diamondMultiplier) };
}

/** Membre VIP vu par un administrateur. */
export interface AdminVipEntry {
  userId: string;
  nickname: string;
  friendCode: string;
  since: string;
  until: string | null;
  source: VipSource;
}

/** Compte trouvé par son code ami (interface admin). */
export interface AdminAccountLookup {
  userId: string;
  nickname: string;
  friendCode: string;
  vip: { since: string; until: string | null; source: VipSource } | null;
}
