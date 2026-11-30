/**
 * Statistiques de fin de partie (GAME_RULES §6). Divertissement uniquement : elles ne remplacent
 * pas le classement officiel. Les manches passées (skipped) sont exclues (PROPOSITION).
 * « Série chanceuse » retirée de la v1 (PROPOSITION).
 */
export interface StatsRound {
  ownerId: string;
  skipped: boolean;
  /** Votes confirmés : votant → joueur désigné (le leurre du propriétaire est ignoré ici). */
  confirmedVotes: ReadonlyMap<string, string>;
}

export interface StatsInput {
  participantIds: readonly string[];
  rounds: readonly StatsRound[];
  /** Nombre de morceaux soumis par joueur. */
  songsSubmitted: ReadonlyMap<string, number>;
}

export type StatKey = 'detective' | 'camouflage' | 'ear' | 'popular' | 'collector';

export interface FinalStat {
  key: StatKey;
  title: string;
  description: string;
  /** Lauréats (plusieurs en cas d'égalité, aucun si la statistique n'a pas de sens). */
  playerIds: string[];
  /** Valeur affichée (ex. « 5 bonnes réponses », « 80 % »). */
  value: string;
  /** Phrase concrète pour comprendre le titre (ex. « A trouvé le bon propriétaire 7 fois sur 9 »). */
  explanation: string;
}

function best(values: Map<string, number>, mode: 'max' | 'min'): { ids: string[]; value: number } | null {
  let target: number | null = null;
  for (const v of values.values()) {
    if (target === null || (mode === 'max' ? v > target : v < target)) target = v;
  }
  if (target === null) return null;
  return { ids: [...values].filter(([, v]) => v === target).map(([id]) => id), value: target };
}

const pct = (r: number) => `${Math.round(r * 100)} %`;
/** Accorde chaque mot (« 2 bonnes réponses »). */
const plural = (n: number, w: string) => `${n} ${n > 1 ? w.split(' ').map((x) => `${x}s`).join(' ') : w}`;

/** Phrase explicative : détaillée pour un seul lauréat, résumée « ex aequo » sinon. */
function explain(result: { ids: string[] } | null, sentence: (id: string) => string): string {
  if (!result || result.ids.length === 0) return '';
  const first = sentence(result.ids[0]!);
  return result.ids.length === 1 ? first : `Ex aequo — ${first.charAt(0).toLowerCase()}${first.slice(1)}`;
}

export function computeFinalStats(input: StatsInput): FinalStat[] {
  const played = input.rounds.filter((r) => !r.skipped);
  const correct = new Map<string, number>();
  const opportunities = new Map<string, number>();
  const designated = new Map<string, number>();
  const discovered = new Map<string, { found: number; possible: number }>();
  for (const id of input.participantIds) {
    correct.set(id, 0);
    opportunities.set(id, 0);
    designated.set(id, 0);
  }

  for (const r of played) {
    const eligible = input.participantIds.filter((id) => id !== r.ownerId);
    let found = 0;
    for (const voter of eligible) {
      opportunities.set(voter, (opportunities.get(voter) ?? 0) + 1);
      const guess = r.confirmedVotes.get(voter);
      if (guess === undefined) continue;
      designated.set(guess, (designated.get(guess) ?? 0) + 1);
      if (guess === r.ownerId) {
        found++;
        correct.set(voter, (correct.get(voter) ?? 0) + 1);
      }
    }
    const d = discovered.get(r.ownerId) ?? { found: 0, possible: 0 };
    discovered.set(r.ownerId, { found: d.found + found, possible: d.possible + eligible.length });
  }

  const stats: FinalStat[] = [];

  const det = best(correct, 'max');
  stats.push({
    key: 'detective',
    title: 'Meilleur détective',
    description: 'Le plus de bonnes réponses',
    playerIds: det && det.value > 0 ? det.ids : [],
    value: det ? plural(det.value, 'bonne réponse') : '',
    explanation: explain(det, (id) =>
      `A trouvé le bon propriétaire ${correct.get(id) ?? 0} fois sur ${opportunities.get(id) ?? 0}`,
    ),
  });

  const camoRatios = new Map(
    [...discovered].filter(([, d]) => d.possible > 0).map(([id, d]) => [id, d.found / d.possible] as const),
  );
  const camo = best(camoRatios, 'min');
  stats.push({
    key: 'camouflage',
    title: 'Maître du camouflage',
    description: 'Le moins souvent démasqué sur ses propres morceaux',
    // Aucun lauréat si même le mieux caché a toujours été démasqué.
    playerIds: camo && camo.value < 1 ? camo.ids : [],
    value: camo ? `démasqué à ${pct(camo.value)}` : '',
    explanation: explain(camo, (id) => {
      const d = discovered.get(id) ?? { found: 0, possible: 0 };
      return `Sur ses morceaux, seulement ${d.found} vote${d.found > 1 ? 's' : ''} sur ${d.possible} l’ont démasqué (${pct(d.possible ? d.found / d.possible : 0)})`;
    }),
  });

  const earRatios = new Map(
    [...opportunities].filter(([, n]) => n > 0).map(([id, n]) => [id, (correct.get(id) ?? 0) / n] as const),
  );
  const ear = best(earRatios, 'max');
  stats.push({
    key: 'ear',
    title: 'Oreille musicale',
    description: 'Le meilleur taux de bonnes réponses',
    playerIds: ear && ear.value > 0 ? ear.ids : [],
    value: ear ? pct(ear.value) : '',
    explanation: explain(ear, (id) => {
      const n = opportunities.get(id) ?? 0;
      const c = correct.get(id) ?? 0;
      return `${plural(c, 'bonne réponse')} sur ${n} manche${n > 1 ? 's' : ''} où il fallait voter (${pct(n ? c / n : 0)})`;
    }),
  });

  const pop = best(designated, 'max');
  stats.push({
    key: 'popular',
    title: 'Le plus populaire',
    description: 'Le plus souvent désigné par les autres',
    playerIds: pop && pop.value > 0 ? pop.ids : [],
    value: pop ? plural(pop.value, 'vote') : '',
    explanation: explain(pop, (id) => `Désigné ${designated.get(id) ?? 0} fois par les autres joueurs, à tort ou à raison`),
  });

  const col = best(new Map(input.participantIds.map((id) => [id, input.songsSubmitted.get(id) ?? 0])), 'max');
  stats.push({
    key: 'collector',
    title: 'Collectionneur',
    description: 'Le plus de musiques soumises',
    playerIds: col && col.value > 0 ? col.ids : [],
    value: col ? plural(col.value, 'musique') : '',
    explanation: explain(col, (id) => `A apporté ${plural(input.songsSubmitted.get(id) ?? 0, 'musique')} à la partie (bonus Malicieux compris)`),
  });

  return stats;
}
