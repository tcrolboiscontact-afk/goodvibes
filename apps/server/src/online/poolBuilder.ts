import { normalizeText, rarityFromDeezerRank, simplifyTitle } from '@musicover/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DEMO_CATALOG_DATA } from '../apple-music/demoCatalogData.js';
import { enlargeArtwork } from '../apple-music/itunesCatalog.js';
import { onlineTracks } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { ARTIST_SEEDS, CHART_COUNTRIES, EXTRA_TRACKS, THEME_SEEDS } from './poolSources.js';

/**
 * Construction du catalogue du mode en ligne, côté serveur uniquement :
 * 1. classements Apple « les plus écoutés » par pays + recherches iTunes (artistes, thèmes) ;
 * 2. popularité Deezer (champ `rank`) → rareté de la carte.
 * Les API Apple et Deezer limitent le débit : la construction est lente (dizaines de minutes)
 * et tourne en arrière-plan. Elle reprend là où elle s'est arrêtée (les morceaux déjà notés
 * par Deezer ne sont pas redemandés).
 */

export interface PoolLog {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
}

export interface PoolBuildOptions {
  fetch?: typeof fetch;
  log?: PoolLog;
  /** Pause entre deux appels Apple (Apple tolère ~20 appels/min). */
  appleIntervalMs?: number;
  /** Pause entre deux appels Deezer (Deezer tolère 50 appels / 5 s). */
  deezerIntervalMs?: number;
  /** Sources à utiliser (tests). */
  sources?: { countries?: readonly string[]; artists?: readonly string[]; themes?: typeof THEME_SEEDS; extras?: typeof EXTRA_TRACKS };
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
}

export interface ItunesSong {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artistId?: number;
  collectionName?: string;
  collectionId?: number;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  primaryGenreName?: string;
  releaseDate?: string;
}

interface Candidate {
  song: ItunesSong;
  sources: Set<string>;
  themes: Set<string>;
}

const sleepDefault = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Clé de doublon : même titre simplifié chez le même artiste principal (single et album…). */
export function dedupeKey(artist: string, title: string): string {
  const mainArtist = normalizeText(artist.split(/,|&| feat\.? | ft\.? /i)[0] ?? artist);
  return `${mainArtist}|${simplifyTitle(title)}`;
}

export function isUsableSong(s: ItunesSong): s is ItunesSong & { trackId: number; trackName: string; artistName: string; previewUrl: string } {
  return !!s.trackId && !!s.trackName && !!s.artistName && !!s.previewUrl && (!s.kind || s.kind === 'song');
}

export function createPoolBuilder(db: Db, opts: PoolBuildOptions = {}) {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? sleepDefault;
  const log = opts.log;
  const appleGap = opts.appleIntervalMs ?? 3_500;
  const deezerGap = opts.deezerIntervalMs ?? 150;
  const now = opts.now ?? (() => new Date());

  let lastApple = 0;
  let lastDeezer = 0;
  async function wait(kind: 'apple' | 'deezer') {
    const gap = kind === 'apple' ? appleGap : deezerGap;
    const last = kind === 'apple' ? lastApple : lastDeezer;
    const delta = Date.now() - last;
    if (delta < gap) await sleep(gap - delta);
    if (kind === 'apple') lastApple = Date.now();
    else lastDeezer = Date.now();
  }

  async function getJson<T>(url: string, kind: 'apple' | 'deezer'): Promise<T | null> {
    for (let attempt = 0; attempt < 3; attempt++) {
      await wait(kind);
      try {
        const res = await doFetch(url, { signal: AbortSignal.timeout(10_000) });
        if (res.status === 403 || res.status === 429) {
          // Trop d'appels : on ralentit franchement.
          await sleep(kind === 'apple' ? 60_000 : 5_000);
          continue;
        }
        if (!res.ok) return null;
        return (await res.json()) as T;
      } catch {
        await sleep(2_000);
      }
    }
    return null;
  }

  async function chartIds(country: string): Promise<string[]> {
    const body = await getJson<{ feed?: { results?: Array<{ id?: string }> } }>(
      `https://rss.applemarketingtools.com/api/v2/${country}/music/most-played/100/songs.json`,
      'apple',
    );
    return (body?.feed?.results ?? []).map((r) => r.id).filter((id): id is string => !!id && /^\d+$/.test(id));
  }

  async function lookup(ids: string[], country: string): Promise<ItunesSong[]> {
    const out: ItunesSong[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const body = await getJson<{ results?: ItunesSong[] }>(
        `https://itunes.apple.com/lookup?${new URLSearchParams({ id: chunk.join(','), country, entity: 'song' })}`,
        'apple',
      );
      out.push(...(body?.results ?? []));
    }
    return out;
  }

  async function search(term: string, limit = 25, country = 'FR'): Promise<ItunesSong[]> {
    const body = await getJson<{ results?: ItunesSong[] }>(
      `https://itunes.apple.com/search?${new URLSearchParams({ term, media: 'music', entity: 'song', limit: String(limit), country })}`,
      'apple',
    );
    return body?.results ?? [];
  }

  /** Rang de popularité Deezer du morceau (null si introuvable). */
  async function deezerRank(artist: string, title: string): Promise<number | null> {
    const mainArtist = artist.split(/,|&| feat\.? | ft\.? /i)[0]?.trim() ?? artist;
    const cleanTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/\s+-\s+.*$/, '').trim();
    const q = `artist:"${mainArtist.replace(/"/g, '')}" track:"${cleanTitle.replace(/"/g, '')}"`;
    const body = await getJson<{ data?: Array<{ rank?: number; title?: string; artist?: { name?: string } }> }>(
      `https://api.deezer.com/search?${new URLSearchParams({ q, limit: '5' })}`,
      'deezer',
    );
    const list = body?.data ?? [];
    const wanted = simplifyTitle(title);
    const exact = list.find((d) => d.title && simplifyTitle(d.title) === wanted);
    const pick = exact ?? list[0];
    return typeof pick?.rank === 'number' ? pick.rank : null;
  }

  /**
   * Collecte les morceaux candidats depuis toutes les sources. `flush` est appelé après chaque
   * source : le travail déjà fait est gardé si le serveur s'arrête en route (Render en veille).
   */
  async function collect(flush?: (batch: Map<string, Candidate>) => Promise<void>): Promise<Map<string, Candidate>> {
    const src = opts.sources ?? {};
    let byKey = new Map<string, Candidate>();
    const all = new Map<string, Candidate>();
    const done = async () => {
      for (const [k, v] of byKey) all.set(k, v);
      if (flush && byKey.size > 0) await flush(byKey);
      byKey = new Map();
    };
    const add = (song: ItunesSong, source: string, theme?: string) => {
      if (!isUsableSong(song)) return;
      const key = dedupeKey(song.artistName, song.trackName);
      let c = byKey.get(key);
      if (!c) {
        c = { song, sources: new Set(), themes: new Set() };
        byKey.set(key, c);
      }
      c.sources.add(source);
      if (theme) c.themes.add(theme);
    };

    for (const country of src.countries ?? CHART_COUNTRIES) {
      const ids = await chartIds(country);
      for (const s of await lookup(ids, country)) add(s, `chart:${country}`);
      log?.info({ country, found: byKey.size }, 'online pool: chart');
      await done();
    }
    for (const artist of new Set(src.artists ?? ARTIST_SEEDS)) {
      const wanted = normalizeText(artist);
      const first = normalizeText(artist.split(/&|,| et /)[0] ?? artist);
      for (const s of await search(artist, 25)) {
        const name = normalizeText(s.artistName ?? '');
        if (name.includes(wanted) || name.includes(first)) add(s, `artist:${wanted}`);
      }
      if (byKey.size >= 200) await done();
    }
    await done();
    log?.info({ total: all.size }, 'online pool: artists');
    for (const theme of src.themes ?? THEME_SEEDS) {
      for (const q of theme.searches) {
        for (const s of await search(q.term, q.limit ?? 30)) {
          const text = `${s.artistName ?? ''} ${s.collectionName ?? ''} ${s.trackName ?? ''}`;
          if (q.match.test(text)) add(s, `theme:${theme.slug}`, theme.slug);
        }
      }
      await done();
    }
    for (const extra of src.extras ?? EXTRA_TRACKS) {
      const wanted = simplifyTitle(extra.title);
      const hit = (await search(`${extra.artist} ${extra.title}`, 5)).find((s) => simplifyTitle(s.trackName ?? '') === wanted);
      if (hit) add(hit, 'extra', extra.theme);
    }
    await done();
    log?.info({ total: all.size }, 'online pool: collected');
    return all;
  }

  /** Enregistre les candidats : nouveaux morceaux ajoutés, sources et thèmes fusionnés. */
  async function save(candidates: Map<string, Candidate>): Promise<number> {
    const existing = await db.select({ id: onlineTracks.id, artist: onlineTracks.artist, title: onlineTracks.title }).from(onlineTracks);
    const idByKey = new Map(existing.map((e) => [dedupeKey(e.artist, e.title), e.id]));
    let added = 0;
    for (const [key, c] of candidates) {
      const s = c.song as ItunesSong & { trackId: number; trackName: string; artistName: string; previewUrl: string };
      const id = idByKey.get(key) ?? String(s.trackId);
      if (!idByKey.has(key)) added++;
      const year = s.releaseDate ? Number(s.releaseDate.slice(0, 4)) : null;
      const values = {
        id,
        title: s.trackName,
        artist: s.artistName,
        artistId: s.artistId ? String(s.artistId) : null,
        album: s.collectionName ?? null,
        albumId: s.collectionId ? String(s.collectionId) : null,
        artworkUrl: enlargeArtwork(s.artworkUrl100),
        previewUrl: s.previewUrl,
        appleMusicUrl: s.trackViewUrl?.startsWith('https://') ? s.trackViewUrl.split('?')[0] + `?i=${s.trackId}` : null,
        genre: s.primaryGenreName?.slice(0, 80) ?? null,
        releaseYear: year && Number.isFinite(year) ? year : null,
        themes: [...c.themes],
        sources: [...c.sources],
        updatedAt: now(),
      };
      await db
        .insert(onlineTracks)
        .values(values)
        .onConflictDoUpdate({
          target: onlineTracks.id,
          set: {
            previewUrl: values.previewUrl,
            artworkUrl: values.artworkUrl,
            updatedAt: values.updatedAt,
            themes: sql`(select coalesce(jsonb_agg(distinct e), '[]'::jsonb) from jsonb_array_elements(${onlineTracks.themes} || excluded.themes) e)`,
            sources: sql`(select coalesce(jsonb_agg(distinct e), '[]'::jsonb) from jsonb_array_elements(${onlineTracks.sources} || excluded.sources) e)`,
          },
        });
    }
    return added;
  }

  /** Note la popularité Deezer des morceaux pas encore notés. */
  async function rate(): Promise<number> {
    const rows = await db
      .select({ id: onlineTracks.id, artist: onlineTracks.artist, title: onlineTracks.title })
      .from(onlineTracks)
      .where(isNull(onlineTracks.deezerRank));
    let rated = 0;
    for (const r of rows) {
      const rank = await deezerRank(r.artist, r.title);
      // Introuvable sur Deezer : 0 (Face B), pour ne pas le redemander à chaque fois.
      const value = rank ?? 0;
      await db
        .update(onlineTracks)
        .set({ deezerRank: value, rarity: rarityFromDeezerRank(value), updatedAt: now() })
        .where(eq(onlineTracks.id, r.id));
      rated++;
      if (rated % 200 === 0) log?.info({ rated, total: rows.length }, 'online pool: deezer');
    }
    return rated;
  }

  async function build(): Promise<{ added: number; rated: number }> {
    let added = 0;
    await collect(async (batch) => {
      added += await save(batch);
    });
    const rated = await rate();
    log?.info({ added, rated }, 'online pool: built');
    return { added, rated };
  }

  return { build, collect, save, rate, deezerRank, chartIds, search };
}

/** Rang Deezer fictif mais stable (démonstration hors ligne). */
function demoRank(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return Math.abs(h) % 1_000_000;
}

/**
 * Démonstration hors ligne (MUSIC_SOURCE=demo, tests) : catalogue de démonstration, sans son.
 * Albums et artistes deviennent des collections comme en vrai.
 */
export async function seedDemoPool(db: Db): Promise<number> {
  const rows = DEMO_CATALOG_DATA.flatMap(([artist, songs]) =>
    songs.map(([title, album, year]) => {
      const id = `demo-${dedupeKey(artist, title).replace(/[^a-z0-9]+/g, '-')}`.slice(0, 40);
      const rank = demoRank(id);
      return {
        id,
        title,
        artist,
        artistId: `demo-${normalizeText(artist).replace(/ /g, '-')}`.slice(0, 40),
        album,
        albumId: `demo-${normalizeText(`${artist} ${album}`).replace(/ /g, '-')}`.slice(0, 40),
        artworkUrl: null,
        previewUrl: null,
        appleMusicUrl: null,
        genre: null,
        releaseYear: year,
        deezerRank: rank,
        rarity: rarityFromDeezerRank(rank),
        themes: [],
        sources: ['demo'],
      };
    }),
  );
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  for (let i = 0; i < unique.length; i += 200) {
    await db.insert(onlineTracks).values(unique.slice(i, i + 200)).onConflictDoNothing();
  }
  return unique.length;
}

/** Âge maximal du catalogue avant reconstruction automatique au démarrage. */
export const POOL_REBUILD_AFTER_MS = 7 * 24 * 3600_000;

export async function poolNeedsBuild(db: Db, now: Date): Promise<boolean> {
  const [row] = await db
    .select({ count: sql<number>`count(*)`, last: sql<string | null>`max(${onlineTracks.updatedAt})` })
    .from(onlineTracks)
    .where(and(eq(onlineTracks.enabled, true), sql`${onlineTracks.previewUrl} is not null`));
  if (!row || Number(row.count) < 200) return true;
  return !row.last || new Date(row.last).getTime() < now.getTime() - POOL_REBUILD_AFTER_MS;
}
