/** Source d'aléa injectable : entier uniforme dans [0, max). Côté serveur : `crypto.randomInt`. */
export type RandomInt = (max: number) => number;

/** Mélange de Fisher-Yates (copie). */
export function shuffle<T>(items: readonly T[], randomInt: RandomInt): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Tire `count` éléments distincts au hasard. */
export function sample<T>(items: readonly T[], count: number, randomInt: RandomInt): T[] {
  return shuffle(items, randomInt).slice(0, Math.max(0, Math.min(count, items.length)));
}
