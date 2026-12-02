import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { onlineTracks } from '../src/db/schema.js';
import { buildCollections } from '../src/online/collections.js';
import { createPoolBuilder, dedupeKey, poolNeedsBuild, seedDemoPool } from '../src/online/poolBuilder.js';
import { createTestDb } from './helpers.js';

const song = (id: number, title: string, artist: string, extra: Record<string, unknown> = {}) => ({
  wrapperType: 'track',
  kind: 'song',
  trackId: id,
  trackName: title,
  artistName: artist,
  artistId: 900 + (artist.length % 5),
  collectionName: 'Album test',
  collectionId: 500,
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/x/100x100bb.jpg',
  previewUrl: `https://audio-ssl.itunes.apple.com/p/${id}.m4a`,
  trackViewUrl: `https://music.apple.com/fr/album/x/500?i=${id}&uo=4`,
  primaryGenreName: 'Pop',
  releaseDate: '2019-05-01T07:00:00Z',
  ...extra,
});

/** Apple et Deezer simulés : aucun appel réseau réel. */
function fakeFetch(calls: string[]): typeof fetch {
  return (async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.includes('rss.applemarketingtools.com')) return json({ feed: { results: [{ id: '1' }, { id: '2' }] } });
    if (url.includes('/lookup')) return json({ results: [song(1, 'Blinding Lights', 'The Weeknd'), song(2, 'Flowers', 'Miley Cyrus')] });
    if (url.includes('/search') && url.includes('itunes')) {
      return json({
        results: [
          song(3, 'Blinding Lights (Radio Edit)', 'The Weeknd'),
          song(4, 'Save Your Tears', 'The Weeknd'),
          song(5, 'Sans extrait', 'The Weeknd', { previewUrl: undefined }),
          song(6, 'Autre', 'Quelqu’un d’autre'),
        ],
      });
    }
    if (url.includes('api.deezer.com')) {
      const q = new URL(url).searchParams.get('q') ?? '';
      return json({ data: [{ title: q.includes('Flowers') ? 'Flowers' : 'x', rank: q.includes('Flowers') ? 960_000 : 300_000 }] });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
}

describe('catalogue du mode en ligne', () => {
  it('charts + artistes, doublons fusionnés, rareté Deezer', async () => {
    const { db, close } = await createTestDb();
    const calls: string[] = [];
    const builder = createPoolBuilder(db, {
      fetch: fakeFetch(calls),
      sleep: async () => undefined,
      appleIntervalMs: 0,
      deezerIntervalMs: 0,
      sources: { countries: ['fr'], artists: ['The Weeknd'], themes: [], extras: [] },
    });
    const res = await builder.build();
    const rows = await db.select().from(onlineTracks);
    // Blinding Lights (chart) et sa version « Radio Edit » ne font qu'un ; « Sans extrait » et « Autre » écartés.
    expect(rows.map((r) => r.title).sort()).toEqual(['Blinding Lights', 'Flowers', 'Save Your Tears']);
    expect(res.added).toBe(3);
    const flowers = rows.find((r) => r.title === 'Flowers')!;
    expect(flowers).toMatchObject({ rarity: 'legende', deezerRank: 960_000, releaseYear: 2019, genre: 'Pop' });
    expect(rows.find((r) => r.title === 'Blinding Lights')!.sources.sort()).toEqual(['artist:the weeknd', 'chart:fr']);
    // Relancer ne redemande pas Deezer pour les morceaux déjà notés.
    calls.length = 0;
    await builder.build();
    expect(calls.some((c) => c.includes('deezer'))).toBe(false);
    await close();
  });

  it('démonstration hors ligne : catalogue semé, collections générées', async () => {
    const { db, close } = await createTestDb();
    const n = await seedDemoPool(db);
    expect(n).toBeGreaterThan(500);
    const tracks = await db.select().from(onlineTracks);
    const collections = buildCollections(tracks);
    expect(collections.some((c) => c.kind === 'artist' && c.name === 'Stromae')).toBe(true);
    expect(await poolNeedsBuild(db, new Date())).toBe(true); // pas d'extraits en démo
    const [stromae] = await db.select().from(onlineTracks).where(eq(onlineTracks.title, 'Papaoutai'));
    expect(stromae?.previewUrl).toBeNull();
    await close();
  });

  it('clé de doublon', () => {
    expect(dedupeKey('Daft Punk feat. Pharrell', 'Get Lucky (Radio Edit)')).toBe(dedupeKey('Daft Punk', 'Get Lucky'));
  });
});
