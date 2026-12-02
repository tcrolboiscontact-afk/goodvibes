/**
 * Réponses du blindtest en ligne (demande de Tim, 02/12/2026) : trouver le titre OU l'artiste
 * suffit. Version simplifiée acceptée : sans « feat. », « remastered », parenthèses, accents,
 * casse ni ponctuation, avec une tolérance de fautes légères.
 */

/** Minuscules, sans accents, « & » → « et », ponctuation → espace, espaces réduits. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/&/g, ' et ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Mentions de version ignorées après un tiret : « - Remastered 2011 », « - Radio Edit »… */
const VERSION_SUFFIX =
  /\s+[-–—]\s+.*\b(remaster(ed)?|version|edit|mix|remix|live|mono|stereo|acoustic|acoustique|deluxe|bonus|from|instrumental|single|explicit|clean|edition|radio)\b.*$/i;

/** Titre simplifié : sans parenthèses/crochets, sans « feat. », sans mention de version. */
export function simplifyTitle(title: string): string {
  const s = title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(VERSION_SUFFIX, ' ')
    .replace(/\s(feat\.?|ft\.?|featuring)\s.*$/i, ' ');
  return normalizeText(s);
}

/** Artistes acceptés : l'artiste complet et chacun des artistes crédités. */
export function artistVariants(artist: string): string[] {
  const full = normalizeText(artist.replace(/\([^)]*\)/g, ' '));
  const parts = artist
    .split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bfeaturing\b|\bx\b|\bvs\.?|\bwith\b|\bet\b|\band\b)\s*/i)
    .map((p) => normalizeText(p))
    .filter((p) => p.length > 0);
  const out = new Set<string>([full, ...parts]);
  // « The Weeknd » : « weeknd » suffit.
  for (const v of [...out]) if (v.startsWith('the ') && v.length > 6) out.add(v.slice(4));
  out.delete('');
  return [...out];
}

export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

/** Fautes tolérées selon la longueur de la réponse attendue. PROPOSITION. */
export function allowedTypos(length: number): number {
  if (length <= 3) return 0;
  if (length <= 6) return 1;
  if (length <= 12) return 2;
  return 3;
}

function close(guess: string, expected: string): boolean {
  if (!guess || !expected) return false;
  if (guess === expected) return true;
  const g = guess.replace(/ /g, '');
  const e = expected.replace(/ /g, '');
  if (g === e) return true;
  const max = allowedTypos(e.length);
  return max > 0 && levenshtein(g, e, max) <= max;
}

export type GuessMatch = 'title' | 'artist' | null;

/** Le titre seul débloque la carte (demande de Tim, 02/12/2026). */
export function matchTitle(guess: string, title: string): boolean {
  const g = normalizeText(guess);
  if (g.length < 1) return false;
  for (const t of new Set([simplifyTitle(title), normalizeText(title)])) if (close(g, t)) return true;
  return false;
}

export function matchArtist(guess: string, artist: string): boolean {
  const g = normalizeText(guess);
  if (g.length < 2) return false;
  return artistVariants(artist).some((a) => close(g, a));
}

/** Compare une proposition au morceau. Le titre l'emporte si les deux correspondent. */
export function matchGuess(guess: string, track: { title: string; artist: string }): GuessMatch {
  const g = normalizeText(guess);
  if (g.length < 2) return null;
  const titles = new Set([simplifyTitle(track.title), normalizeText(track.title)]);
  for (const t of titles) if (close(g, t)) return 'title';
  for (const a of artistVariants(track.artist)) if (close(g, a)) return 'artist';
  return null;
}
