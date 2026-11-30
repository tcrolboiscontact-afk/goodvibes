export interface RankInput {
  playerId: string;
  score: number;
  /** Nombre de bonnes réponses (critère de départage validé). */
  correctAnswers: number;
}

export interface RankedPlayer extends RankInput {
  /** Rang « compétition » : deux ex aequo partagent le rang, le suivant saute (1, 1, 3). */
  rank: number;
}

/**
 * Classement (GAME_RULES §5) : score décroissant, puis bonnes réponses décroissantes.
 * Si l'égalité persiste, les joueurs partagent le rang : aucun autre critère n'est inventé.
 * L'ordre d'affichage entre ex aequo suit l'ordre d'entrée (stable).
 */
export function rankPlayers(players: readonly RankInput[]): RankedPlayer[] {
  const sorted = players
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.score - a.p.score || b.p.correctAnswers - a.p.correctAnswers || a.i - b.i)
    .map(({ p }) => p);
  const out: RankedPlayer[] = [];
  sorted.forEach((p, i) => {
    const prev = out[i - 1];
    const tied = prev && prev.score === p.score && prev.correctAnswers === p.correctAnswers;
    out.push({ ...p, rank: tied ? prev.rank : i + 1 });
  });
  return out;
}

/** Gagnants : tous les joueurs au rang 1 (plusieurs en cas d'égalité persistante). */
export function winners(ranked: readonly RankedPlayer[]): RankedPlayer[] {
  return ranked.filter((p) => p.rank === 1);
}
