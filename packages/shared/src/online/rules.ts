import type { Amounts } from '../shop/economy.js';

/**
 * Mode « Goodvibes en ligne » (demande de Tim, 02/12/2026).
 * VALIDÉ : 1 partie par heure comptée depuis le début de la dernière, 1 à 5 joueurs, départ 30 s
 * après l'arrivée du premier joueur, 8 morceaux, extraits de 30 s, podium en Disques d'or et
 * Disque de diamant pour le 1er seulement.
 * PROPOSITION : durées d'intro et de révélation, nombre d'essais, montants.
 */
export const ONLINE_RULES = {
  maxPlayers: 5,
  /** Attente avant le départ, comptée depuis l'arrivée du premier joueur. */
  lobbyMs: 30_000,
  /** Pas de nouvelle arrivée dans les dernières secondes de l'attente. */
  lobbyClosingMs: 3_000,
  rounds: 8,
  /** Écran d'introduction avant le premier extrait (chargement du son). */
  introMs: 5_000,
  snippetMs: 30_000,
  /** Pause entre deux morceaux : animation de découverte selon la rareté. */
  revealMs: 8_000,
  /** Une partie par heure, comptée depuis le début de la dernière. */
  cooldownMs: 3_600_000,
  /** Compte de test (code ami de Tim, demande du 02/12/2026) : 30 s entre deux parties. */
  testerCooldownMs: 30_000,
  /** PROPOSITION : une invitation d'ami garde la salle ouverte au moins 30 s de plus… */
  inviteExtensionMs: 30_000,
  /** … sans dépasser 2 minutes d'attente au total. */
  lobbyMaxMs: 120_000,
  /** Essais par morceau (anti-force brute). */
  maxGuessesPerRound: 25,
  guessMaxLength: 80,
} as const;

/**
 * Gains de podium (partie à 2 joueurs ou plus, au moins une bonne réponse). PROPOSITION.
 * Le Disque de diamant ne va qu'au 1er (VALIDÉ).
 */
export const ONLINE_PODIUM_REWARD: Record<number, Amounts> = {
  1: { gold: 40, diamond: 1 },
  2: { gold: 25, diamond: 0 },
  3: { gold: 15, diamond: 0 },
};

/** Récompense d'une collection complétée, selon sa taille. PROPOSITION. */
export function collectionReward(size: number): Amounts {
  return {
    gold: Math.min(600, Math.max(50, size * 15)),
    diamond: size >= 20 ? 3 : size >= 10 ? 2 : 1,
  };
}

export interface OnlineScore {
  userId: string;
  correct: number;
  /** Somme des temps de réponse (ms) des morceaux trouvés. */
  totalMs: number;
}

/**
 * Classement : nombre de bonnes réponses, puis rapidité (somme des temps de réponse).
 * Égalité parfaite : même place (classement « 1, 1, 3 »).
 */
export function rankOnline<T extends OnlineScore>(scores: readonly T[]): Array<T & { rank: number }> {
  const sorted = [...scores].sort((a, b) => b.correct - a.correct || a.totalMs - b.totalMs);
  const out: Array<T & { rank: number }> = [];
  sorted.forEach((s, i) => {
    const prev = out[i - 1];
    const rank = prev && prev.correct === s.correct && prev.totalMs === s.totalMs ? prev.rank : i + 1;
    out.push({ ...s, rank });
  });
  return out;
}

/** Gain de podium d'un joueur classé (rien en solo ni sans bonne réponse). */
export function podiumReward(rank: number, correct: number, rankedGame: boolean): Amounts | null {
  if (!rankedGame || correct <= 0) return null;
  return ONLINE_PODIUM_REWARD[rank] ?? null;
}
