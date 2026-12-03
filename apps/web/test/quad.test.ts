import { describe, expect, it } from 'vitest';
import { projectPoint, type Pt } from '../src/lib/quad.js';

describe('perspective des cadres de Ma salle', () => {
  it('les quatre coins du carré tombent sur les coins du cadre', () => {
    const q: [Pt, Pt, Pt, Pt] = [
      [40, 340],
      [76, 350],
      [76, 480],
      [40, 485],
    ];
    const corners: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    corners.forEach(([u, v], i) => {
      const [x, y] = projectPoint(q, u, v);
      expect(x).toBeCloseTo(q[i]![0], 3);
      expect(y).toBeCloseTo(q[i]![1], 3);
    });
  });
});
