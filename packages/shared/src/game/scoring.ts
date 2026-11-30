import type { AdultVariant } from '../settings.js';

/**
 * Règles de calcul d'une manche (GAME_RULES §2, §3). Fonctions pures, sans I/O.
 *
 * Dénominateur (VALIDÉ) : tous les joueurs non propriétaires présents au lancement.
 * Un non-vote (déconnecté, parti, délai expiré, choix non confirmé) compte comme une mauvaise réponse.
 * Le vote du propriétaire est un leurre : enregistré mais ignoré.
 */
export interface RoundInput {
  ownerId: string;
  /** Joueurs présents au lancement (participants), propriétaire compris. */
  participantIds: readonly string[];
  /** Votes CONFIRMÉS uniquement : votant → joueur désigné. */
  confirmedVotes: ReadonlyMap<string, string>;
}

export interface RoundOutcome {
  /** Votants éligibles = participants sauf le propriétaire. */
  eligibleVoterIds: string[];
  /** Votants éligibles ayant désigné le propriétaire. */
  correctVoterIds: string[];
  /** correct / éligibles (0 si aucun éligible). */
  correctRatio: number;
  ownerPoints: 0 | 1 | 2;
  /** Points gagnés par joueur sur la manche (les joueurs à 0 sont omis). */
  pointsDelta: Record<string, number>;
}

export function computeRound(input: RoundInput): RoundOutcome {
  const eligibleVoterIds = input.participantIds.filter((id) => id !== input.ownerId);
  const correctVoterIds = eligibleVoterIds.filter((id) => input.confirmedVotes.get(id) === input.ownerId);
  const n = eligibleVoterIds.length;
  const correct = correctVoterIds.length;
  const correctRatio = n === 0 ? 0 : correct / n;

  let ownerPoints: 0 | 1 | 2;
  if (correct === 0) ownerPoints = 2;
  // Frontière inclusive : exactement 50 % → 0 point. Comparaison entière pour éviter les flottants.
  else if (correct * 2 >= n) ownerPoints = 0;
  else ownerPoints = 1;

  const pointsDelta: Record<string, number> = {};
  for (const id of correctVoterIds) pointsDelta[id] = 1;
  if (ownerPoints > 0) pointsDelta[input.ownerId] = ownerPoints;

  return { eligibleVoterIds, correctVoterIds, correctRatio, ownerPoints, pointsDelta };
}

export interface SipInstruction {
  playerId: string;
  sips: number;
  /** Raison affichée au joueur. */
  reason: string;
}

/** Consignes de gorgées du mode +18. L'option « Je passe » est toujours proposée côté interface. */
export function computeSips(variant: AdultVariant, ownerId: string, outcome: RoundOutcome): SipInstruction[] {
  const correct = outcome.correctVoterIds.length;
  const n = outcome.eligibleVoterIds.length;
  const plural = (k: number, word: string) => `${k} ${word}${k > 1 ? 's' : ''}`;

  if (variant === 'PETITE_SOIF') {
    if (correct > 0 && correct * 2 >= n) {
      return [{ playerId: ownerId, sips: 1, reason: `${plural(correct, 'joueur')} t'ont découvert — 1 gorgée` }];
    }
    return [];
  }

  // BOIS_LA_TASSE
  if (correct === 0) {
    return outcome.eligibleVoterIds.map((playerId) => ({
      playerId,
      sips: 1,
      reason: 'Personne n’a trouvé le propriétaire — 1 gorgée',
    }));
  }
  return [
    {
      playerId: ownerId,
      sips: correct,
      reason: `${plural(correct, 'joueur')} t'ont découvert — ${plural(correct, 'gorgée')}`,
    },
  ];
}
