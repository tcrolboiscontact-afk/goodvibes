import type { CatalogSong } from '@musicover/shared';
import { DomainError } from '../errors.js';
import { MAX_SEARCH_RESULTS, appleMusicSongUrl, toCatalogSong, type AppleMusicCatalog } from './catalog.js';
import type { CatalogEntry } from './fakeCatalog.js';
import { normalizeText } from './search.js';

/**
 * Point d'accès Apple « iTunes Search » (sans clé), appelé depuis le serveur uniquement.
 * Les identifiants (trackId) sont ceux du catalogue Apple Music.
 * PROPOSITION : usage en développement ; autorisation d'usage dans le jeu toujours à confirmer.
 */
export const ITUNES_BASE_URL = 'https://itunes.apple.com';

export interface ItunesOptions {
  fetch?: typeof fetch;
  now?: () => number;
  country?: string;
  /** Durée de vie du cache des recherches (défaut 10 min). */
  cacheTtlMs?: number;
  /** Requêtes sortantes max par minute (Apple tolère ~20/min/IP). */
  maxRequestsPerMinute?: number;
  timeoutMs?: number;
  /**
   * Attente max dans la file quand le quota par minute est atteint (défaut 20 s) :
   * au-delà, la recherche est refusée avec un message clair plutôt que de rester bloquée.
   */
  maxQueueWaitMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

interface ItunesTrack {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
}

/** Pochette agrandie en 300×300 (même chemin d'URL, autre taille). */
export function enlargeArtwork(url: string | undefined): string | null {
  if (!url) return null;
  return url.replace(/\/\d+x\d+(bb)?(\.\w+)$/, '/300x300bb$2');
}

/** Ne garde que les morceaux avec un extrait exploitable. */
export function mapItunesTrack(t: ItunesTrack): CatalogEntry | null {
  if (!t.trackId || !t.trackName || !t.artistName || !t.previewUrl) return null;
  if (t.kind && t.kind !== 'song') return null;
  return {
    catalogId: String(t.trackId),
    title: t.trackName,
    artistName: t.artistName,
    albumName: t.collectionName ?? '',
    artworkUrl: enlargeArtwork(t.artworkUrl100),
    previewUrl: t.previewUrl,
    // Durée de l'extrait non fournie : mesurée par le lecteur du MDJ au chargement.
    previewDurationMs: null,
  };
}

export function createItunesCatalog(opts: ItunesOptions = {}): AppleMusicCatalog {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const country = opts.country ?? 'FR';
  const ttl = opts.cacheTtlMs ?? 10 * 60_000;
  const maxPerMinute = opts.maxRequestsPerMinute ?? 18;
  const timeoutMs = opts.timeoutMs ?? 8_000;
  const maxQueueWaitMs = opts.maxQueueWaitMs ?? 20_000;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  const searchCache = new Map<string, { at: number; results: CatalogSong[] }>();
  /** Morceaux déjà vus (recherche ou lookup) : évite de rappeler Apple pour relire un titre. */
  const songs = new Map<string, CatalogEntry>();
  const requestTimes: number[] = [];

  /**
   * File d'attente des appels (validé par Tim, 03/12/2026) : quand le quota par minute est
   * atteint, l'appel attend son tour (créneau réservé) au lieu d'échouer tout de suite.
   * Les créneaux réservés restent triés : l'attente ne dépasse jamais maxQueueWaitMs.
   */
  async function takeSlot(): Promise<void> {
    const t = now();
    while (requestTimes.length && t - requestTimes[0]! >= 60_000) requestTimes.shift();
    let slot = t;
    if (requestTimes.length >= maxPerMinute) slot = requestTimes[requestTimes.length - maxPerMinute]! + 60_000;
    slot = Math.max(slot, requestTimes.at(-1) ?? slot);
    const wait = slot - t;
    if (wait > maxQueueWaitMs) {
      throw new DomainError(
        'CATALOG_RATE_LIMITED',
        `Trop de recherches d’un coup : réessaie dans ${Math.ceil(wait / 1000)} s.`,
      );
    }
    requestTimes.push(slot);
    if (wait > 0) await sleep(wait);
  }

  async function call(path: string, params: Record<string, string>): Promise<ItunesTrack[]> {
    await takeSlot();
    const url = `${ITUNES_BASE_URL}${path}?${new URLSearchParams(params).toString()}`;
    let res: Response;
    try {
      res = await doFetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      throw new DomainError('CATALOG_UNAVAILABLE', 'Le catalogue Apple ne répond pas. Vérifie la connexion internet.');
    }
    if (res.status === 403 || res.status === 429) {
      throw new DomainError('CATALOG_RATE_LIMITED', 'Apple limite les recherches pour le moment : réessaie dans une minute.');
    }
    if (!res.ok) throw new DomainError('CATALOG_UNAVAILABLE', 'Le catalogue Apple est indisponible pour le moment.');
    const body = (await res.json().catch(() => null)) as { results?: ItunesTrack[] } | null;
    return Array.isArray(body?.results) ? body.results : [];
  }

  function remember(tracks: ItunesTrack[]): CatalogEntry[] {
    const out: CatalogEntry[] = [];
    for (const t of tracks) {
      const e = mapItunesTrack(t);
      if (e && !out.some((x) => x.catalogId === e.catalogId)) {
        songs.set(e.catalogId, e);
        out.push(e);
      }
    }
    return out;
  }

  return {
    mode: 'itunes',
    songUrl: (catalogId) => appleMusicSongUrl(catalogId, country),
    async search(term, limit = MAX_SEARCH_RESULTS) {
      const key = normalizeText(term);
      if (!key) return [];
      const cached = searchCache.get(key);
      if (cached && now() - cached.at < ttl) return cached.results.slice(0, limit);
      const tracks = await call('/search', {
        term: term.trim(),
        country,
        media: 'music',
        entity: 'song',
        limit: String(MAX_SEARCH_RESULTS),
      });
      const results = remember(tracks).map(toCatalogSong);
      searchCache.set(key, { at: now(), results });
      return results.slice(0, limit);
    },
    async getSong(catalogId) {
      const known = songs.get(catalogId);
      if (known) return known;
      if (!/^\d{1,20}$/.test(catalogId)) return null;
      const tracks = await call('/lookup', { id: catalogId, country, entity: 'song' });
      return remember(tracks).find((e) => e.catalogId === catalogId) ?? null;
    },
  };
}
