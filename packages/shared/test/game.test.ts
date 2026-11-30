import fc from 'fast-check';
import { randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildQueue,
  canBuildValidQueue,
  computeRound,
  computeSips,
  isValidQueue,
  rankPlayers,
  winners,
  type QueueItem,
} from '../src/index.js';

const P = ['A', 'B', 'C', 'D', 'E', 'F'];

function round(owner: string, participants: string[], votes: Record<string, string>) {
  return computeRound({ ownerId: owner, participantIds: participants, confirmedVotes: new Map(Object.entries(votes)) });
}

describe('points mode Basique', () => {
  it('0 bonne réponse → +2 au propriétaire', () => {
    const r = round('A', P.slice(0, 4), { B: 'C', C: 'D', D: 'B' });
    expect(r.ownerPoints).toBe(2);
    expect(r.pointsDelta).toEqual({ A: 2 });
  });

  it('au moins une bonne réponse mais moins de 50 % → +1', () => {
    // 5 éligibles, 2 corrects = 40 %
    const r = round('A', P, { B: 'A', C: 'A', D: 'B', E: 'B', F: 'C' });
    expect(r.ownerPoints).toBe(1);
    expect(r.pointsDelta).toEqual({ A: 1, B: 1, C: 1 });
  });

  it('exactement 50 % → 0 point au propriétaire (frontière inclusive)', () => {
    // 4 éligibles, 2 corrects
    const r = round('A', P.slice(0, 5), { B: 'A', C: 'A', D: 'B', E: 'B' });
    expect(r.correctRatio).toBe(0.5);
    expect(r.ownerPoints).toBe(0);
    expect(r.pointsDelta).toEqual({ B: 1, C: 1 });
  });

  it('plus de 50 % → 0 point au propriétaire', () => {
    const r = round('A', P.slice(0, 4), { B: 'A', C: 'A', D: 'A' });
    expect(r.ownerPoints).toBe(0);
  });

  it('le vote leurre du propriétaire est ignoré, il ne gagne jamais le point de bonne réponse', () => {
    const r = round('A', P.slice(0, 4), { A: 'A', B: 'C', C: 'D', D: 'B' });
    expect(r.eligibleVoterIds).not.toContain('A');
    expect(r.correctVoterIds).toEqual([]);
    expect(r.pointsDelta).toEqual({ A: 2 });
  });

  it('un non-vote compte comme une mauvaise réponse (reste dans le dénominateur)', () => {
    // 4 éligibles : 1 correct, 3 sans vote → 25 % → +1
    const r = round('A', P.slice(0, 5), { B: 'A' });
    expect(r.eligibleVoterIds).toHaveLength(4);
    expect(r.ownerPoints).toBe(1);
    // 2 éligibles : 1 correct, 1 sans vote → 50 % → 0
    expect(round('A', P.slice(0, 3), { B: 'A' }).ownerPoints).toBe(0);
  });

  it('propriété : chaque bon votant gagne exactement 1, le propriétaire 0/1/2 selon le ratio', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 12 }),
        fc.array(fc.nat({ max: 20 }), { minLength: 12, maxLength: 12 }),
        fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }),
        (n, guesses, voted) => {
          const ids = Array.from({ length: n }, (_, i) => `p${i}`);
          const votes: Record<string, string> = {};
          ids.forEach((id, i) => {
            if (voted[i]) votes[id] = ids[guesses[i]! % n]!;
          });
          const r = round('p0', ids, votes);
          const correct = r.correctVoterIds.length;
          for (const id of r.correctVoterIds) expect(r.pointsDelta[id]).toBe(1);
          expect(r.correctVoterIds).not.toContain('p0');
          const expected = correct === 0 ? 2 : correct * 2 >= n - 1 ? 0 : 1;
          expect(r.ownerPoints).toBe(expected);
        },
      ),
    );
  });
});

describe('mode +18', () => {
  it('Petite soif : ≥ 50 % → seul le propriétaire boit 1 gorgée', () => {
    const r = round('A', P.slice(0, 5), { B: 'A', C: 'A', D: 'B', E: 'B' });
    expect(computeSips('PETITE_SOIF', 'A', r)).toEqual([expect.objectContaining({ playerId: 'A', sips: 1 })]);
  });

  it('Petite soif : < 50 % → personne ne boit', () => {
    const r = round('A', P, { B: 'A' });
    expect(computeSips('PETITE_SOIF', 'A', r)).toEqual([]);
    expect(computeSips('PETITE_SOIF', 'A', round('A', P, {}))).toEqual([]);
  });

  it('Bois la tasse : personne ne trouve → tous les autres boivent 1 gorgée', () => {
    const r = round('A', P.slice(0, 4), { B: 'C' });
    const sips = computeSips('BOIS_LA_TASSE', 'A', r);
    expect(sips.map((s) => s.playerId)).toEqual(['B', 'C', 'D']);
    expect(sips.every((s) => s.sips === 1)).toBe(true);
  });

  it('Bois la tasse : le propriétaire boit autant de gorgées que de bonnes réponses', () => {
    const r = round('A', P, { B: 'A', C: 'A', D: 'A' });
    const sips = computeSips('BOIS_LA_TASSE', 'A', r);
    expect(sips).toEqual([{ playerId: 'A', sips: 3, reason: '3 joueurs t\'ont découvert — 3 gorgées' }]);
  });

  it('parle de gorgées, jamais de verres', () => {
    const all = [
      ...computeSips('BOIS_LA_TASSE', 'A', round('A', P, {})),
      ...computeSips('BOIS_LA_TASSE', 'A', round('A', P, { B: 'A' })),
      ...computeSips('PETITE_SOIF', 'A', round('A', P.slice(0, 3), { B: 'A' })),
    ];
    for (const s of all) {
      expect(s.reason).toMatch(/gorgée/);
      expect(s.reason).not.toMatch(/verre/i);
    }
  });
});

describe('file de lecture : les deux dernières musiques ont des propriétaires différents', () => {
  const itemsArb = fc
    .array(fc.constantFrom('a', 'b', 'c', 'd'), { minLength: 2, maxLength: 40 })
    .map((owners) => owners.map((ownerId, i) => ({ id: `s${i}`, ownerId })))
    .filter(canBuildValidQueue);

  it('propriété : la file est une permutation valide', () => {
    fc.assert(
      fc.property(itemsArb, (items) => {
        const q = buildQueue(items, randomInt);
        expect(isValidQueue(q)).toBe(true);
        expect([...q].map((x) => x.id).sort()).toEqual(items.map((x) => x.id).sort());
      }),
      { numRuns: 300 },
    );
  });

  it('cas difficile : un seul morceau d’un autre joueur', () => {
    const items: QueueItem[] = [
      ...Array.from({ length: 30 }, (_, i) => ({ id: `a${i}`, ownerId: 'a' })),
      { id: 'b0', ownerId: 'b' },
    ];
    for (let i = 0; i < 50; i++) {
      const q = buildQueue(items, randomInt);
      expect(isValidQueue(q)).toBe(true);
      // b0 est forcément l'une des deux dernières.
      expect(q.slice(-2).map((x) => x.id)).toContain('b0');
    }
  });

  it('repli déterministe quand l’aléa produit toujours une file invalide', () => {
    const items: QueueItem[] = [
      { id: '1', ownerId: 'a' },
      { id: '2', ownerId: 'b' },
      { id: '3', ownerId: 'a' },
      { id: '4', ownerId: 'a' },
    ];
    // randomInt(max) = max - 1 → shuffle identité → [1,2,3,4] invalide (a, a à la fin).
    const q = buildQueue(items, (max) => max - 1);
    expect(isValidQueue(q)).toBe(true);
  });

  it('deux morceaux consécutifs du même joueur restent possibles ailleurs dans la file', () => {
    const items: QueueItem[] = [
      { id: '1', ownerId: 'a' },
      { id: '2', ownerId: 'a' },
      { id: '3', ownerId: 'b' },
      { id: '4', ownerId: 'c' },
    ];
    expect(isValidQueue(items)).toBe(true);
  });

  it('refuse un seul propriétaire', () => {
    expect(() =>
      buildQueue(
        [
          { id: '1', ownerId: 'a' },
          { id: '2', ownerId: 'a' },
        ],
        randomInt,
      ),
    ).toThrow();
  });
});

describe('classement et égalités', () => {
  it('départage par bonnes réponses', () => {
    const r = rankPlayers([
      { playerId: 'A', score: 5, correctAnswers: 2 },
      { playerId: 'B', score: 5, correctAnswers: 4 },
      { playerId: 'C', score: 7, correctAnswers: 1 },
    ]);
    expect(r.map((p) => [p.playerId, p.rank])).toEqual([
      ['C', 1],
      ['B', 2],
      ['A', 3],
    ]);
  });

  it('égalité persistante → plusieurs gagnants, rang partagé', () => {
    const r = rankPlayers([
      { playerId: 'A', score: 5, correctAnswers: 3 },
      { playerId: 'B', score: 5, correctAnswers: 3 },
      { playerId: 'C', score: 2, correctAnswers: 3 },
    ]);
    expect(r.map((p) => p.rank)).toEqual([1, 1, 3]);
    expect(winners(r).map((p) => p.playerId)).toEqual(['A', 'B']);
  });
});
