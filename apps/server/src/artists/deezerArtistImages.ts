import { normalizeText } from '../apple-music/search.js';

/**
 * Photos d'artistes via l'API publique Deezer (gratuite, sans clé), demande de Tim du 01/12/2026.
 * Uniquement pour l'affichage des artistes favoris du profil : la musique, les extraits et les
 * pochettes restent fournis par Apple (pas de couche multi-provider pour le jeu).
 */
export const DEEZER_SEARCH_URL = 'https://api.deezer.com/search/artist';

interface DeezerArtist {
  name?: string;
  picture_big?: string;
  picture_medium?: string;
  picture_xl?: string;
}

/** Deezer renvoie une image grise générique pour les artistes sans photo : à ignorer. */
const PLACEHOLDER = /\/images\/artist\/\/|\/artist\/d41d8cd98f00b204e9800998ecf8427e\//;

/** Photo du premier artiste dont le nom correspond exactement (casse et accents ignorés). */
export function pickDeezerImage(list: DeezerArtist[], artistName: string): string | null {
  const wanted = normalizeText(artistName);
  const match = list.find((a) => a.name && normalizeText(a.name) === wanted);
  const url = match?.picture_big ?? match?.picture_medium ?? match?.picture_xl ?? null;
  if (!url || !url.startsWith('https://') || PLACEHOLDER.test(url)) return null;
  return url;
}

export interface DeezerOptions {
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

const TTL_MS = 24 * 3600_000;
/** En cas d'échec réseau, on ne redemande pas avant 5 minutes. */
const FAILURE_TTL_MS = 5 * 60_000;
const MAX_ENTRIES = 2000;

export function createDeezerArtistImages(opts: DeezerOptions = {}) {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const cache = new Map<string, { until: number; url: string | null }>();
  const pending = new Map<string, Promise<string | null>>();

  function remember(key: string, url: string | null, ttl: number) {
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
    cache.set(key, { until: now() + ttl, url });
  }

  async function lookup(artistName: string, key: string): Promise<string | null> {
    try {
      const url = `${DEEZER_SEARCH_URL}?${new URLSearchParams({ q: artistName.trim(), limit: '5' }).toString()}`;
      const res = await doFetch(url, { signal: AbortSignal.timeout(opts.timeoutMs ?? 4000) });
      if (!res.ok) throw new Error(`Deezer ${res.status}`);
      const body = (await res.json()) as { data?: DeezerArtist[]; error?: unknown };
      if (body.error || !Array.isArray(body.data)) throw new Error('Deezer : réponse inattendue');
      const image = pickDeezerImage(body.data, artistName);
      remember(key, image, TTL_MS);
      return image;
    } catch {
      remember(key, null, FAILURE_TTL_MS);
      return null;
    }
  }

  return async function artistImage(artistName: string): Promise<string | null> {
    const key = normalizeText(artistName);
    if (!key) return null;
    const hit = cache.get(key);
    if (hit && hit.until > now()) return hit.url;
    const inflight = pending.get(key);
    if (inflight) return inflight;
    const p = lookup(artistName, key).finally(() => pending.delete(key));
    pending.set(key, p);
    return p;
  };
}
