import { artistVariants, normalizeText, raritiesByUniverse, simplifyTitle, type CardRarity } from '@musicover/shared';
import { and, desc, eq, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { DEMO_CATALOG_DATA } from '../apple-music/demoCatalogData.js';
import { enlargeArtwork } from '../apple-music/itunesCatalog.js';
import { onlinePoolBuilds, onlineTracks } from '../db/schema.js';
import type { Db } from '../db/types.js';
import { ARTIST_SEEDS, CHART_COUNTRIES, EXTRA_TRACKS, THEME_SEEDS, TRACKS_PER_ARTIST } from './poolSources.js';
import { rarityUniverse } from './works.js';

/**
 * Construction du catalogue du mode en ligne, côté serveur uniquement :
 * 1. classements Apple « les plus écoutés » par pays + recherches iTunes (artistes, thèmes) ;
 * 2. popularité Deezer (champ `rank`) de chaque morceau, et fans de chaque artiste ;
 * 3. rareté selon la place du morceau dans le classement de popularité du catalogue.
 *
 * Les API limitent le débit : la construction est lente et tourne en arrière-plan. Elle est
 * enregistrée au fil de l'eau et reprend où elle s'était arrêtée (table online_pool_builds).
 *
 * Correctif du 02/12/2026 : un échec d'appel Deezer (quota, réseau) était enregistré comme une
 * popularité nulle, d'où des cartes toutes « Face B ». Désormais un échec laisse le morceau à
 * renoter, et seul un morceau vraiment introuvable sur Deezer est marqué (-1).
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

/** Rang Deezer : nombre, « introuvable », ou échec (null : à refaire plus tard). */
export type DeezerLookup = { rank: number; artistId: string | null } | 'not-found' | null;

const sleepDefault = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Clé de doublon : même titre simplifié chez le même artiste principal (single et album…). */
export function dedupeKey(artist: string, title: string): string {
  const mainArtist = normalizeText(artist.split(/,|&| feat\.? | ft\.? /i)[0] ?? artist);
  return `${mainArtist}|${simplifyTitle(title)}`;
}

export function isUsableSong(s: ItunesSong): s is ItunesSong & { trackId: number; trackName: string; artistName: string; previewUrl: string } {
  return !!s.trackId && !!s.trackName && !!s.artistName && !!s.previewUrl && (!s.kind || s.kind === 'song');
}

/** L'artiste du morceau correspond-il à l'artiste recherché (mot entier, pas une sous-chaîne) ? */
export function sameArtist(songArtist: string, wanted: string): boolean {
  const have = new Set(artistVariants(songArtist));
  return artistVariants(wanted).some((w) => have.has(w));
}

export function createPoolBuilder(db: Db, opts: PoolBuildOptions = {}) {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? sleepDefault;
  const log = opts.log;
  const appleGap = opts.appleIntervalMs ?? 3_300;
  const deezerGap = opts.deezerIntervalMs ?? 130;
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

  /** null = échec (réseau, quota) après plusieurs essais. */
  async function getJson<T>(url: string, kind: 'apple' | 'deezer'): Promise<T | null> {
    for (let attempt = 0; attempt < 4; attempt++) {
      await wait(kind);
      try {
        const res = await doFetch(url, { signal: AbortSignal.timeout(10_000) });
        if (res.status === 403 || res.status === 429 || res.status >= 500) {
          await sleep(kind === 'apple' ? 60_000 : 5_000);
          continue;
        }
        if (!res.ok) return null;
        const body = (await res.json()) as T & { error?: { code?: number } };
        // Deezer répond 200 avec { error: { code: 4 } } quand le quota est dépassé.
        if (kind === 'deezer' && body && typeof body === 'object' && 'error' in body && body.error) {
          if (body.error.code === 4 || body.error.code === 700) {
            await sleep(5_000);
            continue;
          }
          return null;
        }
        return body;
      } catch {
        await sleep(2_000);
      }
    }
    return null;
  }

  async function chartIds(country: string): Promise<string[] | null> {
    const body = await getJson<{ feed?: { results?: Array<{ id?: string }> } }>(
      `https://rss.applemarketingtools.com/api/v2/${country}/music/most-played/100/songs.json`,
      'apple',
    );
    if (!body) return null;
    return (body.feed?.results ?? []).map((r) => r.id).filter((id): id is string => !!id && /^\d+$/.test(id));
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

  async function search(term: string, limit = 25, country = 'FR'): Promise<ItunesSong[] | null> {
    const body = await getJson<{ results?: ItunesSong[] }>(
      `https://itunes.apple.com/search?${new URLSearchParams({ term, media: 'music', entity: 'song', limit: String(limit), country })}`,
      'apple',
    );
    return body ? (body.results ?? []) : null;
  }

  /** Popularité Deezer du morceau. */
  async function deezerTrack(artist: string, title: string): Promise<DeezerLookup> {
    const mainArtist = artist.split(/,|&| feat\.? | ft\.? /i)[0]?.trim() ?? artist;
    const cleanTitle = title.replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/\s+-\s+.*$/, '').trim();
    type Hit = { rank?: number; title?: string; artist?: { id?: number; name?: string } };
    const ask = async (q: string) => getJson<{ data?: Hit[] }>(`https://api.deezer.com/search?${new URLSearchParams({ q, limit: '10' })}`, 'deezer');
    let body = await ask(`artist:"${mainArtist.replace(/"/g, '')}" track:"${cleanTitle.replace(/"/g, '')}"`);
    if (!body) return null;
    // Recherche stricte vide : recherche libre (accents, orthographes différentes).
    if (!body.data?.length) {
      body = await ask(`${mainArtist} ${cleanTitle}`);
      if (!body) return null;
    }
    const list = (body.data ?? []).filter((d) => typeof d.rank === 'number');
    if (list.length === 0) return 'not-found';
    const wanted = simplifyTitle(title);
    const byArtist = list.filter((d) => d.artist?.name && sameArtist(d.artist.name, mainArtist));
    const pick = byArtist.find((d) => d.title && simplifyTitle(d.title) === wanted) ?? byArtist[0] ?? list.find((d) => d.title && simplifyTitle(d.title) === wanted);
    if (!pick) return 'not-found';
    return { rank: pick.rank!, artistId: pick.artist?.id ? String(pick.artist.id) : null };
  }

  /** Fans et photo d'un artiste Deezer (null si échec). */
  async function deezerArtist(id: string): Promise<{ fans: number; picture: string | null } | 'not-found' | null> {
    const body = await getJson<{ nb_fan?: number; picture_big?: string }>(`https://api.deezer.com/artist/${encodeURIComponent(id)}`, 'deezer');
    if (!body) return null;
    if (typeof body.nb_fan !== 'number') return 'not-found';
    const pic = body.picture_big?.startsWith('https://') && !/\/artist\/\/|d41d8cd98f00b204e9800998ecf8427e/.test(body.picture_big) ? body.picture_big : null;
    return { fans: body.nb_fan, picture: pic };
  }

  // ---------- Enregistrement ----------
  let idByKey: Map<string, string> | null = null;

  async function save(candidates: Map<string, Candidate>): Promise<number> {
    if (!idByKey) {
      const existing = await db.select({ id: onlineTracks.id, artist: onlineTracks.artist, title: onlineTracks.title }).from(onlineTracks);
      idByKey = new Map(existing.map((e) => [dedupeKey(e.artist, e.title), e.id]));
    }
    let added = 0;
    for (const [key, c] of candidates) {
      const s = c.song as ItunesSong & { trackId: number; trackName: string; artistName: string; previewUrl: string };
      const known = idByKey.get(key);
      const id = known ?? String(s.trackId);
      if (!known) {
        added++;
        idByKey.set(key, id);
      }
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
            // Un morceau à l'extrait mort revient si Apple fournit un nouvel extrait.
            previewDeadAt: sql`case when ${onlineTracks.previewUrl} is distinct from excluded.preview_url then null else ${onlineTracks.previewDeadAt} end`,
            artworkUrl: values.artworkUrl,
            updatedAt: values.updatedAt,
            themes: sql`(select coalesce(jsonb_agg(distinct e), '[]'::jsonb) from jsonb_array_elements(${onlineTracks.themes} || excluded.themes) e)`,
            sources: sql`(select coalesce(jsonb_agg(distinct e), '[]'::jsonb) from jsonb_array_elements(${onlineTracks.sources} || excluded.sources) e)`,
          },
        });
    }
    return added;
  }

  // ---------- Sources (reprise possible) ----------
  interface Source {
    key: string;
    run: (add: (song: ItunesSong, source: string, theme?: string) => void) => Promise<boolean>;
  }

  function sourcesList(): Source[] {
    const src = opts.sources ?? {};
    const list: Source[] = [];
    // Jeux vidéo et thèmes d'abord (demande de Tim), puis artistes, puis classements.
    for (const theme of src.themes ?? THEME_SEEDS) {
      theme.searches.forEach((q, i) =>
        list.push({
          key: `theme:${theme.slug}:${i}`,
          run: async (add) => {
            const res = await search(q.term, q.limit ?? 30);
            if (!res) return false;
            for (const s of res) {
              const text = `${s.artistName ?? ''} ${s.collectionName ?? ''} ${s.trackName ?? ''}`;
              if (q.match.test(text)) add(s, `theme:${theme.slug}`, theme.slug);
            }
            return true;
          },
        }),
      );
    }
    const seen = new Set<string>();
    for (const artist of src.artists ?? ARTIST_SEEDS) {
      const wanted = normalizeText(artist);
      if (seen.has(wanted)) continue;
      seen.add(wanted);
      list.push({
        key: `artist:${wanted}`,
        run: async (add) => {
          const res = await search(artist, TRACKS_PER_ARTIST);
          if (!res) return false;
          for (const s of res) if (s.artistName && sameArtist(s.artistName, artist)) add(s, `artist:${wanted}`);
          return true;
        },
      });
    }
    for (const country of src.countries ?? CHART_COUNTRIES) {
      list.push({
        key: `chart:${country}`,
        run: async (add) => {
          const ids = await chartIds(country);
          if (!ids) return false;
          for (const s of await lookup(ids, country)) add(s, `chart:${country}`);
          return true;
        },
      });
    }
    (src.extras ?? EXTRA_TRACKS).forEach((extra, i) =>
      list.push({
        key: `extra:${i}:${normalizeText(extra.artist + ' ' + extra.title)}`,
        run: async (add) => {
          const wanted = simplifyTitle(extra.title);
          const res = await search(`${extra.artist} ${extra.title}`, 5);
          if (!res) return false;
          const hit = res.find((s) => simplifyTitle(s.trackName ?? '') === wanted);
          if (hit) add(hit, 'extra', extra.theme);
          return true;
        },
      }),
    );
    return list;
  }

  /** Construction en cours (non terminée) ou nouvelle. */
  async function currentBuild(): Promise<{ id: string; done: Set<string> }> {
    const [open] = await db.select().from(onlinePoolBuilds).where(isNull(onlinePoolBuilds.finishedAt)).orderBy(desc(onlinePoolBuilds.startedAt)).limit(1);
    if (open) return { id: open.id, done: new Set(open.doneSources) };
    // Sources ajoutées depuis une construction récente : on ne va chercher que les nouvelles
    // (la reconstruction complète reste hebdomadaire).
    const [recent] = await db
      .select()
      .from(onlinePoolBuilds)
      .where(gt(onlinePoolBuilds.finishedAt, new Date(now().getTime() - POOL_REBUILD_AFTER_MS)))
      .orderBy(desc(onlinePoolBuilds.finishedAt))
      .limit(1);
    const done = recent?.doneSources ?? [];
    const [created] = await db.insert(onlinePoolBuilds).values({ startedAt: now(), doneSources: done }).returning();
    return { id: created!.id, done: new Set(done) };
  }

  async function collect(): Promise<{ added: number; build: string }> {
    const build = await currentBuild();
    let added = 0;
    let index = 0;
    const list = sourcesList();
    for (const source of list) {
      index++;
      if (build.done.has(source.key)) continue;
      const batch = new Map<string, Candidate>();
      const add = (song: ItunesSong, from: string, theme?: string) => {
        if (!isUsableSong(song)) return;
        const key = dedupeKey(song.artistName, song.trackName);
        let c = batch.get(key);
        if (!c) {
          c = { song, sources: new Set(), themes: new Set() };
          batch.set(key, c);
        }
        c.sources.add(from);
        if (theme) c.themes.add(theme);
      };
      const ok = await source.run(add);
      if (batch.size > 0) added += await save(batch);
      // Une source en échec (Apple indisponible) sera retentée à la prochaine construction.
      if (ok) {
        build.done.add(source.key);
        await db
          .update(onlinePoolBuilds)
          .set({ doneSources: [...build.done] })
          .where(eq(onlinePoolBuilds.id, build.id));
      }
      if (index % 25 === 0) log?.info({ index, total: list.length, added }, 'online pool: sources');
    }
    return { added, build: build.id };
  }

  /** Note la popularité Deezer des morceaux pas encore notés. */
  async function rate(): Promise<number> {
    const rows = await db
      .select({ id: onlineTracks.id, artist: onlineTracks.artist, title: onlineTracks.title })
      .from(onlineTracks)
      .where(isNull(onlineTracks.deezerRank));
    let rated = 0;
    let failures = 0;
    for (const r of rows) {
      const res = await deezerTrack(r.artist, r.title);
      if (res === null) {
        // Deezer indisponible : on arrête, on reprendra plus tard (rien n'est faussé).
        if (++failures >= 15) {
          log?.warn({ rated }, 'online pool: Deezer indisponible, notation reportée');
          break;
        }
        continue;
      }
      failures = 0;
      await db
        .update(onlineTracks)
        .set(res === 'not-found' ? { deezerRank: -1 } : { deezerRank: res.rank, deezerArtistId: res.artistId })
        .where(eq(onlineTracks.id, r.id));
      rated++;
      if (rated % 500 === 0) {
        log?.info({ rated, total: rows.length }, 'online pool: deezer');
        await recomputeRarities();
      }
    }
    return rated;
  }

  /** Fans et photo des artistes Deezer pas encore renseignés. */
  async function rateArtists(): Promise<number> {
    const rows = await db
      .selectDistinct({ id: onlineTracks.deezerArtistId })
      .from(onlineTracks)
      .where(and(isNotNull(onlineTracks.deezerArtistId), isNull(onlineTracks.artistFans)));
    let done = 0;
    let failures = 0;
    for (const { id } of rows) {
      if (!id) continue;
      const info = await deezerArtist(id);
      if (!info) {
        if (++failures >= 15) break;
        continue;
      }
      failures = 0;
      await db
        .update(onlineTracks)
        // -1 : artiste introuvable (ne pas redemander à chaque construction).
        .set(info === 'not-found' ? { artistFans: -1 } : { artistFans: info.fans, artistPictureUrl: info.picture })
        .where(eq(onlineTracks.deezerArtistId, id));
      done++;
    }
    return done;
  }

  async function build(): Promise<{ added: number; rated: number }> {
    // Raretés justes tout de suite avec ce qui est déjà noté.
    await recomputeRarities();
    const { added, build: buildId } = await collect();
    const rated = await rate();
    await rateArtists();
    await recomputeRarities();
    const pending = await db.select({ n: sql<number>`count(*)` }).from(onlineTracks).where(isNull(onlineTracks.deezerRank));
    const list = sourcesList();
    const [b] = await db.select().from(onlinePoolBuilds).where(eq(onlinePoolBuilds.id, buildId)).limit(1);
    const allSources = list.every((s) => b?.doneSources.includes(s.key));
    if (allSources && Number(pending[0]?.n ?? 0) === 0) {
      await db.update(onlinePoolBuilds).set({ finishedAt: now() }).where(eq(onlinePoolBuilds.id, buildId));
    }
    log?.info({ added, rated, finished: allSources }, 'online pool: built');
    return { added, rated };
  }

  async function recomputeRarities(): Promise<void> {
    await recomputeRaritiesIn(db);
  }

  /** Clés de toutes les sources (pour savoir si de nouvelles sources ont été ajoutées). */
  function sourceKeys(): string[] {
    return sourcesList().map((s) => s.key);
  }

  return { build, collect, save, rate, rateArtists, recomputeRarities, deezerTrack, deezerArtist, chartIds, search, sourceKeys };
}

/**
 * Recalcule la rareté de tout le catalogue selon la popularité Deezer (répartition fixe), à part
 * pour les univers films & séries et jeux vidéo (choix de Tim, 02/12/2026). Retourne le nombre de
 * cartes changées.
 */
export async function recomputeRaritiesIn(db: Db): Promise<number> {
  const rows = await db
    .select({ id: onlineTracks.id, rank: onlineTracks.deezerRank, rarity: onlineTracks.rarity, themes: onlineTracks.themes, genre: onlineTracks.genre })
    .from(onlineTracks);
  const next = raritiesByUniverse(new Map(rows.map((r) => [r.id, { rank: r.rank, universe: rarityUniverse(r) }])));
  let changed = 0;
  const changes = new Map<CardRarity, string[]>();
  for (const r of rows) {
    const rarity = next.get(r.id) ?? 'faceb';
    if (rarity === r.rarity) continue;
    let ids = changes.get(rarity);
    if (!ids) changes.set(rarity, (ids = []));
    ids.push(r.id);
    changed++;
  }
  for (const [rarity, ids] of changes) {
    for (let i = 0; i < ids.length; i += 500) {
      await db.update(onlineTracks).set({ rarity }).where(inArray(onlineTracks.id, ids.slice(i, i + 500)));
    }
  }
  return changed;
}

/** Rang Deezer fictif mais stable (démonstration hors ligne). */
function demoRank(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return 100_000 + (Math.abs(h) % 900_000);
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
        artistFans: demoRank(artist) * 20,
        themes: [],
        sources: ['demo'],
      };
    }),
  );
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  for (let i = 0; i < unique.length; i += 200) {
    await db.insert(onlineTracks).values(unique.slice(i, i + 200)).onConflictDoNothing();
  }
  await recomputeRaritiesIn(db);
  return unique.length;
}

/** Âge maximal du catalogue avant reconstruction automatique au démarrage. */
export const POOL_REBUILD_AFTER_MS = 7 * 24 * 3600_000;

/**
 * À construire (ou à reprendre) : construction inachevée, aucune construction terminée depuis
 * une semaine, nouvelles sources (`sourceKeys`) jamais parcourues, morceaux pas encore notés par Deezer.
 */
export async function poolNeedsBuild(db: Db, at: Date, sourceKeys?: readonly string[]): Promise<boolean> {
  const [recent] = await db
    .select({ id: onlinePoolBuilds.id, doneSources: onlinePoolBuilds.doneSources })
    .from(onlinePoolBuilds)
    .where(gt(onlinePoolBuilds.finishedAt, new Date(at.getTime() - POOL_REBUILD_AFTER_MS)))
    .orderBy(desc(onlinePoolBuilds.finishedAt))
    .limit(1);
  if (!recent) return true;
  // Nouvelles sources ajoutées depuis la dernière construction : à compléter tout de suite.
  if (sourceKeys && sourceKeys.some((k) => !recent.doneSources.includes(k))) return true;
  const [pending] = await db.select({ n: sql<number>`count(*)` }).from(onlineTracks).where(isNull(onlineTracks.deezerRank));
  return Number(pending?.n ?? 0) > 0;
}
