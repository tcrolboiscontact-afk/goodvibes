import { describe, expect, it } from 'vitest';
import { computeFinalStats, type StatsRound } from '../src/index.js';

const P = ['A', 'B', 'C', 'D'];
const round = (ownerId: string, votes: Record<string, string>, skipped = false): StatsRound => ({
  ownerId,
  skipped,
  confirmedVotes: new Map(Object.entries(votes)),
});

describe('statistiques de fin de partie', () => {
  const rounds = [
    round('A', { B: 'A', C: 'A', D: 'B' }), // A démasqué 2/3
    round('B', { A: 'C', C: 'D', D: 'C' }), // B jamais démasqué
    round('C', { A: 'C', B: 'C', D: 'A' }), // C démasqué 2/3
    round('D', { A: 'B', B: 'D', C: 'B' }), // D démasqué 1/3
    round('A', { B: 'A', C: 'A', D: 'A' }, true), // passé : ignoré
  ];
  const stats = Object.fromEntries(
    computeFinalStats({
      participantIds: P,
      rounds,
      songsSubmitted: new Map([
        ['A', 2],
        ['B', 1],
        ['C', 1],
        ['D', 1],
      ]),
    }).map((s) => [s.key, s]),
  );

  it('meilleur détective : le plus de bonnes réponses (égalités conservées)', () => {
    // A:1 (C), B:3 (A, C, D), C:1 (A), D:0
    expect(stats.detective!.playerIds).toEqual(['B']);
    expect(stats.detective!.value).toBe('3 bonnes réponses');
    expect(stats.detective!.explanation).toBe('A trouvé le bon propriétaire 3 fois sur 3');
  });

  it('maître du camouflage : le moins souvent démasqué', () => {
    expect(stats.camouflage!.playerIds).toEqual(['B']);
    expect(stats.camouflage!.value).toBe('démasqué à 0 %');
    expect(stats.camouflage!.explanation).toBe('Sur ses morceaux, seulement 0 vote sur 3 l’ont démasqué (0 %)');
  });

  it('le plus populaire : le plus souvent désigné', () => {
    // désignations : A:3, B:3, C:4, D:2
    expect(stats.popular!.playerIds).toEqual(['C']);
    expect(stats.popular!.value).toBe('4 votes');
  });

  it('collectionneur et oreille musicale', () => {
    expect(stats.collector!.playerIds).toEqual(['A']);
    expect(stats.ear!.playerIds).toEqual(['B']);
  });

  it('les manches passées sont exclues', () => {
    const only = computeFinalStats({
      participantIds: P,
      rounds: [round('A', { B: 'A' }, true)],
      songsSubmitted: new Map(),
    });
    expect(only.find((s) => s.key === 'detective')!.playerIds).toEqual([]);
  });
});
