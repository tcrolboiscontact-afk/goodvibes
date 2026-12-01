import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { CatalogSong } from '@musicover/shared';
import { DomainError } from '../errors.js';
import { MAX_SEARCH_RESULTS, appleMusicSongUrl, toCatalogSong, type AppleMusicCatalog } from './catalog.js';
import type { CatalogEntry } from './fakeCatalog.js';
import { normalizeText } from './search.js';

/**
 * Point d'accès officiel Apple Music API (catalogue), PRÉPARÉ mais inactif tant que
 * APPLE_TEAM_ID, APPLE_KEY_ID et APPLE_PRIVATE_KEY_PATH ne sont pas définis.
 * Le jeton développeur (JWT ES256) est signé côté serveur ; la clé privée ne quitte jamais le serveur.
 */
export const APPLE_MUSIC_BASE_URL = 'https://api.music.apple.com/v1';

export interface AppleMusicCredentials {
  teamId: string;
  keyId: string;
  privateKeyPath: string;
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

/** Jeton développeur Apple Music : JWT ES256 (en-tête kid, iss = Team ID). Durée max Apple : 6 mois. */
export function createDeveloperToken(
  creds: { teamId: string; keyId: string; privateKey: KeyObject },
  nowSec: number,
  ttlSec = 12 * 3600,
): string {
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: creds.keyId }));
  const payload = b64url(JSON.stringify({ iss: creds.teamId, iat: nowSec, exp: nowSec + ttlSec }));
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: creds.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${payload}.${b64url(signature)}`;
}

interface AppleSong {
  id: string;
  attributes?: {
    name?: string;
    artistName?: string;
    albumName?: string;
    artwork?: { url?: string };
    previews?: Array<{ url?: string }>;
  };
}

export function mapAppleSong(s: AppleSong): CatalogEntry | null {
  const a = s.attributes;
  const preview = a?.previews?.[0]?.url;
  if (!a?.name || !a.artistName || !preview) return null;
  return {
    catalogId: s.id,
    title: a.name,
    artistName: a.artistName,
    albumName: a.albumName ?? '',
    artworkUrl: a.artwork?.url ? a.artwork.url.replace('{w}', '300').replace('{h}', '300') : null,
    previewUrl: preview,
    previewDurationMs: null,
  };
}

interface AppleArtist {
  id: string;
  attributes?: { name?: string; artwork?: { url?: string } };
}

/** Taille des photos d'artistes demandée à Apple (affichées en cercle, jusqu'à ~160 px en 2x). */
export const ARTIST_IMAGE_SIZE = 400;

/** Photo du premier artiste dont le nom correspond (casse et accents ignorés), sinon null. */
export function pickArtistImage(list: AppleArtist[], artistName: string): string | null {
  const wanted = normalizeText(artistName);
  const match = list.find((a) => a.attributes?.name && normalizeText(a.attributes.name) === wanted);
  const url = match?.attributes?.artwork?.url;
  return url ? url.replace('{w}', String(ARTIST_IMAGE_SIZE)).replace('{h}', String(ARTIST_IMAGE_SIZE)) : null;
}

export interface AppleMusicApiOptions {
  credentials: AppleMusicCredentials;
  storefront?: string;
  fetch?: typeof fetch;
  now?: () => number;
  cacheTtlMs?: number;
}

export function createAppleMusicApiCatalog(opts: AppleMusicApiOptions): AppleMusicCatalog {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const storefront = opts.storefront ?? 'fr';
  const ttl = opts.cacheTtlMs ?? 10 * 60_000;
  const privateKey = createPrivateKey(readFileSync(opts.credentials.privateKeyPath));
  let token: { value: string; exp: number } | null = null;
  const searchCache = new Map<string, { at: number; results: CatalogSong[] }>();
  const songs = new Map<string, CatalogEntry>();

  function developerToken(): string {
    const nowSec = Math.floor(now() / 1000);
    if (!token || token.exp - nowSec < 600) {
      const ttlSec = 12 * 3600;
      token = {
        value: createDeveloperToken({ teamId: opts.credentials.teamId, keyId: opts.credentials.keyId, privateKey }, nowSec, ttlSec),
        exp: nowSec + ttlSec,
      };
    }
    return token.value;
  }

  const artistImages = new Map<string, { at: number; url: string | null }>();
  const ARTIST_IMAGE_TTL_MS = 24 * 3600_000;
  const MAX_ARTIST_IMAGES = 2000;

  async function call(path: string, params: Record<string, string>): Promise<AppleSong[]> {
    const body = await callRaw(path, params);
    return body?.results?.songs?.data ?? body?.data ?? [];
  }

  async function callRaw(
    path: string,
    params: Record<string, string>,
  ): Promise<{ data?: AppleSong[]; results?: { songs?: { data?: AppleSong[] }; artists?: { data?: AppleArtist[] } } } | null> {
    const url = `${APPLE_MUSIC_BASE_URL}${path}?${new URLSearchParams(params).toString()}`;
    let res: Response;
    try {
      res = await doFetch(url, {
        headers: { authorization: `Bearer ${developerToken()}` },
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new DomainError('CATALOG_UNAVAILABLE', 'Apple Music ne répond pas. Vérifie la connexion internet.');
    }
    if (res.status === 429) throw new DomainError('CATALOG_RATE_LIMITED', 'Apple Music limite les requêtes : réessaie dans un instant.');
    if (!res.ok) throw new DomainError('CATALOG_UNAVAILABLE', 'Apple Music est indisponible pour le moment.');
    return (await res.json().catch(() => null)) as {
      data?: AppleSong[];
      results?: { songs?: { data?: AppleSong[] }; artists?: { data?: AppleArtist[] } };
    } | null;
  }

  function remember(list: AppleSong[]): CatalogEntry[] {
    const out: CatalogEntry[] = [];
    for (const s of list) {
      const e = mapAppleSong(s);
      if (e) {
        songs.set(e.catalogId, e);
        out.push(e);
      }
    }
    return out;
  }

  return {
    mode: 'apple-music',
    songUrl: (catalogId) => appleMusicSongUrl(catalogId, storefront),
    async search(term, limit = MAX_SEARCH_RESULTS) {
      const key = normalizeText(term);
      if (!key) return [];
      const cached = searchCache.get(key);
      if (cached && now() - cached.at < ttl) return cached.results.slice(0, limit);
      const list = await call(`/catalog/${storefront}/search`, {
        term: term.trim(),
        types: 'songs',
        limit: String(MAX_SEARCH_RESULTS),
      });
      const results = remember(list).map(toCatalogSong);
      searchCache.set(key, { at: now(), results });
      return results.slice(0, limit);
    },
    async getSong(catalogId) {
      const known = songs.get(catalogId);
      if (known) return known;
      if (!/^\d{1,20}$/.test(catalogId)) return null;
      return remember(await call(`/catalog/${storefront}/songs`, { ids: catalogId }))[0] ?? null;
    },
    async getArtistImage(artistName) {
      const key = normalizeText(artistName);
      if (!key) return null;
      const cached = artistImages.get(key);
      if (cached && now() - cached.at < ARTIST_IMAGE_TTL_MS) return cached.url;
      let url: string | null = null;
      try {
        const body = await callRaw(`/catalog/${storefront}/search`, { term: artistName.trim(), types: 'artists', limit: '5' });
        url = pickArtistImage(body?.results?.artists?.data ?? [], artistName);
      } catch {
        // Photo facultative : en cas d'erreur, le profil affiche les pochettes (pas de mise en cache).
        return null;
      }
      if (artistImages.size >= MAX_ARTIST_IMAGES) artistImages.delete(artistImages.keys().next().value!);
      artistImages.set(key, { at: now(), url });
      return url;
    },
  };
}
