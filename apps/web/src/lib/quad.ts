/**
 * Perspective des cadres de « Ma salle » : la matrice CSS (matrix3d) qui envoie un carré de
 * 100 × 100 px sur les quatre coins d'un cadre dessiné (haut gauche, haut droit, bas droit, bas
 * gauche, en px). Calcul d'homographie classique, quelques multiplications par cadre.
 */
export type Pt = readonly [number, number];

export function quadMatrix(q: readonly [Pt, Pt, Pt, Pt], size = 100): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  // Homographie du carré unité vers le quadrilatère (Heckbert).
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den === 0 ? 0 : (sx * dy2 - dx2 * sy) / den;
  const h = den === 0 ? 0 : (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  // Du carré de « size » px vers le carré unité, puis colonnes de matrix3d.
  const k = 1 / size;
  const m = [a * k, d * k, 0, g * k, b * k, e * k, 0, h * k, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((v) => +v.toFixed(6)).join(',')})`;
}

/** Applique l'homographie à un point (u, v) du carré : sert aux tests. */
export function projectPoint(q: readonly [Pt, Pt, Pt, Pt], u: number, v: number): Pt {
  const m = quadMatrix(q, 1)
    .slice(9, -1)
    .split(',')
    .map(Number);
  const w = m[3]! * u + m[7]! * v + m[15]!;
  return [(m[0]! * u + m[4]! * v + m[12]!) / w, (m[1]! * u + m[5]! * v + m[13]!) / w];
}
