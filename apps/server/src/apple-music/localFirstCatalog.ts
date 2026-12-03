import type { CatalogSong } from '@musicover/shared';
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/types.js';
import { onlineTracks } from '../db/schema.js';
import { DomainError } from '../errors.js';
import { MAX_SEARCH_RESULTS, toCatalogSong, type AppleMusicCatalog } from './catalog.js';
import type { CatalogEntry } from './fakeCatalog.js';
import { normalizeText } from './search.js';

/** Au-delà de ce nombre de résultats locaux, Apple n'est pas appelé du tout. */
export const LOCAL_ENOUGH_RESULTS = 10;

const ACCENTS_FROM = 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝŸŒÆ';
const ACCENTS_TO = 'aaaaaaceeeeiiiinooooouuuuyyoaAAAAAACEEEEIIIINOOOOOUUUUYYOA';

/**
 * Recherche « d'abord notre catalogue, puis Apple » (validé par Tim, 03/12/2026) : les morceaux
 * du mode en ligne (table online_tracks, déjà relus chez Apple) répondent sans appel réseau.
 * Apple n'est appelé que si le catalogue local trouve peu de résultats ; si Apple refuse
 * (quota, réseau) alors que le local a trouvé quelque chose, les résultats locaux suffisent.
 */
export function withLocalCatalog(inner: AppleMusicCatalog, db: Db): AppleMusicCatalog {
  const haystack = sql`lower(translate(${onlineTracks.title} || ' ' || ${onlineTracks.artist} || ' ' || coalesce(${onlineTracks.album}, ''), ${ACCENTS_FROM}, ${ACCENTS_TO}))`;
  const usable = and(eq(onlineTracks.enabled, true), isNotNull(onlineTracks.previewUrl), isNull(onlineTracks.previewDeadAt), sql`${onlineTracks.id} ~ '^[0-9]+$'`);

  function toEntry(r: typeof onlineTracks.$inferSelect): CatalogEntry {
    return {
      catalogId: r.id,
      title: r.title,
      artistName: r.artist,
      albumName: r.album ?? '',
      artworkUrl: r.artworkUrl,
      previewUrl: r.previewUrl!,
      previewDurationMs: null,
    };
  }

  async function searchLocal(term: string, limit: number): Promise<CatalogSong[]> {
    const words = normalizeText(term).split(' ').filter((w) => w.length > 0).slice(0, 6);
    if (!words.length) return [];
    const rows = await db
      .select()
      .from(onlineTracks)
      .where(and(usable, ...words.map((w) => sql`${haystack} like ${`%${w}%`}`)))
      .orderBy(sql`${onlineTracks.deezerRank} desc nulls last`, desc(onlineTracks.id))
      .limit(limit);
    return rows.map((r) => toCatalogSong(toEntry(r)));
  }

  return {
    ...inner,
    mode: inner.mode,
    async search(term, limit = MAX_SEARCH_RESULTS) {
      const local = await searchLocal(term, limit).catch(() => [] as CatalogSong[]);
      if (local.length >= Math.min(limit, LOCAL_ENOUGH_RESULTS)) return local.slice(0, limit);
      let remote: CatalogSong[];
      try {
        remote = await inner.search(term, limit);
      } catch (e) {
        if (local.length && e instanceof DomainError) return local;
        throw e;
      }
      const seen = new Set(local.map((s) => s.catalogId));
      return [...local, ...remote.filter((s) => !seen.has(s.catalogId))].slice(0, limit);
    },
    async getSong(catalogId) {
      if (/^\d{1,20}$/.test(catalogId)) {
        const [row] = await db
          .select()
          .from(onlineTracks)
          .where(and(usable, eq(onlineTracks.id, catalogId)))
          .limit(1)
          .catch(() => []);
        if (row) return toEntry(row);
      }
      return inner.getSong(catalogId);
    },
  };
}
