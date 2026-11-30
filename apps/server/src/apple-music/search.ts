/**
 * Recherche tolérante pour le catalogue de démonstration : insensible à la casse et aux accents,
 * correspondance partielle par mots, tolérance aux fautes légères (Levenshtein), tri par pertinence.
 */

/** Minuscules, sans accents ni ponctuation, espaces normalisés. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[’'`]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
    .trim();
}

export function tokenize(s: string): string[] {
  return normalizeText(s).split(' ').filter(Boolean);
}

/** Distance de Levenshtein bornée (arrête dès que la borne est dépassée). */
export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

/** Fautes tolérées selon la longueur du mot cherché. */
export function allowedTypos(word: string): number {
  if (word.length >= 8) return 2;
  if (word.length >= 4) return 1;
  return 0;
}

/** Score d'un mot de la requête contre les mots d'un champ (0 = pas de correspondance). */
function wordScore(q: string, words: readonly string[]): number {
  let best = 0;
  const typos = allowedTypos(q);
  for (const w of words) {
    if (w === q) return 10;
    if (w.startsWith(q)) best = Math.max(best, q.length >= 2 ? 7 : 3);
    else if (q.length >= 3 && w.includes(q)) best = Math.max(best, 4);
    else if (typos > 0) {
      // Faute de frappe sur le mot entier, ou sur le début d'un mot plus long.
      const d = Math.min(levenshtein(q, w, typos), levenshtein(q, w.slice(0, q.length), typos));
      if (d <= typos) best = Math.max(best, d === 1 ? 3 : 2);
    }
  }
  return best;
}

export interface SearchableFields {
  title: string;
  artistName: string;
  albumName: string;
}

interface Indexed<T> {
  item: T;
  title: string[];
  artist: string[];
  album: string[];
  titleText: string;
  artistText: string;
}

export function buildIndex<T extends SearchableFields>(items: readonly T[]): Indexed<T>[] {
  return items.map((item) => ({
    item,
    title: tokenize(item.title),
    artist: tokenize(item.artistName),
    album: tokenize(item.albumName),
    titleText: normalizeText(item.title),
    artistText: normalizeText(item.artistName),
  }));
}

/**
 * Chaque mot de la requête doit correspondre (exact, début, partiel ou faute légère)
 * au titre, à l'artiste ou à l'album. Le titre et l'artiste pèsent plus que l'album.
 */
export function searchIndex<T>(index: readonly Indexed<T>[], query: string, limit = 25): T[] {
  const words = tokenize(query);
  if (words.length === 0) return [];
  const phrase = words.join(' ');
  const scored: Array<{ item: T; score: number; order: number }> = [];
  index.forEach((e, order) => {
    let total = 0;
    for (const q of words) {
      const s = Math.max(wordScore(q, e.title) * 1.15, wordScore(q, e.artist) * 1.2, wordScore(q, e.album) * 0.6);
      if (s === 0) return;
      total += s;
    }
    if (e.titleText === phrase || e.artistText === phrase) total += 15;
    else if (e.titleText.startsWith(phrase) || e.artistText.startsWith(phrase)) total += 6;
    scored.push({ item: e.item, score: total, order });
  });
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.slice(0, limit).map((s) => s.item);
}
