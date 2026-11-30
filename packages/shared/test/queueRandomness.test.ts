import { randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildQueue, isValidQueue, type QueueItem } from '../src/index.js';

const DRAWS = 2000;

function items(spec: Record<string, number>): QueueItem[] {
  return Object.entries(spec).flatMap(([owner, n]) => Array.from({ length: n }, (_, i) => ({ id: `${owner}${i}`, ownerId: owner })));
}

/** File « groupée » : tous les morceaux d'un joueur se suivent, joueur par joueur. */
function isGrouped(q: readonly QueueItem[]): boolean {
  const seen = new Set<string>();
  for (let i = 0; i < q.length; i++) {
    const o = q[i]!.ownerId;
    if (i > 0 && q[i - 1]!.ownerId !== o && seen.has(o)) return false;
    seen.add(o);
  }
  return true;
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  return arr.flatMap((x, i) => permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p]));
}

describe('aléa de la file de lecture (crypto.randomInt + Fisher-Yates + rejet)', () => {
  it('chaque morceau apparaît à chaque position avec une fréquence proche de l’uniforme', () => {
    const list = items({ A: 3, B: 3 });
    const freq = new Map<string, number[]>(list.map((x) => [x.id, Array(list.length).fill(0)]));
    for (let d = 0; d < DRAWS; d++) {
      buildQueue(list, randomInt).forEach((x, pos) => {
        const row = freq.get(x.id)!;
        row[pos] = (row[pos] ?? 0) + 1;
      });
    }
    // Uniforme attendu : 1/6 ≈ 333 tirages par case (symétrie entre les deux joueurs).
    for (const row of freq.values()) {
      for (const n of row) {
        expect(n / DRAWS).toBeGreaterThan(0.12);
        expect(n / DRAWS).toBeLessThan(0.22);
      }
    }
  });

  it('les files groupées par joueur ne sont pas plus fréquentes que le hasard le prévoit', () => {
    const list = items({ A: 2, B: 2, C: 1 });
    const valid = permutations(list).filter(isValidQueue);
    const expected = valid.filter(isGrouped).length / valid.length;
    let grouped = 0;
    for (let d = 0; d < DRAWS; d++) if (isGrouped(buildQueue(list, randomInt))) grouped++;
    expect(grouped / DRAWS).toBeLessThan(expected * 1.5 + 0.01);
  });

  it('non-régression : « tout P1 puis tout P2 » reste rare et l’ordre change d’une partie à l’autre', () => {
    const list = items({ P1: 3, P2: 3, P3: 2 });
    const sequences = new Set<string>();
    let p1ThenP2 = 0;
    for (let d = 0; d < DRAWS; d++) {
      const q = buildQueue(list, randomInt);
      const owners = q.map((x) => x.ownerId).join(',');
      sequences.add(q.map((x) => x.id).join(','));
      if (owners.startsWith('P1,P1,P1,P2,P2,P2')) p1ThenP2++;
    }
    // Probabilité théorique ≈ 1/560 ; on tolère large mais on exclut tout biais systématique.
    expect(p1ThenP2 / DRAWS).toBeLessThan(0.01);
    expect(sequences.size).toBeGreaterThan(DRAWS * 0.8);
  });
});
