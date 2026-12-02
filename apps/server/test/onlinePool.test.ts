import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { onlineTracks } from '../src/db/schema.js';
import { buildCollections } from '../src/online/collections.js';
import { createPoolBuilder, dedupeKey, poolNeedsBuild, recomputeRaritiesIn, sameArtist, seedDemoPool } from '../src/online/poolBuilder.js';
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
      const artist = q.includes('Miley') ? 'Miley Cyrus' : 'The Weeknd';
      return json({ data: [{ title: q.includes('Flowers') ? 'Flowers' : 'x', rank: q.includes('Flowers') ? 960_000 : 300_000, artist: { id: 77, name: artist } }] });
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
    // Blinding Lights (artiste) et sa version du classement ne font qu'un ; « Sans extrait » et « Autre » écartés.
    expect(rows.map((r) => r.title).sort()).toEqual(['Blinding Lights (Radio Edit)', 'Flowers', 'Save Your Tears']);
    expect(res.added).toBe(3);
    const flowers = rows.find((r) => r.title === 'Flowers')!;
    expect(flowers).toMatchObject({ rarity: 'hit', deezerRank: 960_000, releaseYear: 2019, genre: 'Pop' });
    expect(rows.find((r) => r.title.startsWith('Blinding Lights'))!.sources.sort()).toEqual(['artist:the weeknd', 'chart:fr']);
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

  it('Deezer saturé : rien n’est noté 0, la notation reprend plus tard', async () => {
    const { db, close } = await createTestDb();
    let quota = true;
    const base = fakeFetch([]);
    const fetchQuota = (async (input: string | URL) => {
      if (quota && String(input).includes('api.deezer.com')) return new Response(JSON.stringify({ error: { type: 'Exception', message: 'Quota limit exceeded', code: 4 } }), { status: 200 });
      return base(input);
    }) as typeof fetch;
    const builder = createPoolBuilder(db, {
      fetch: fetchQuota,
      sleep: async () => undefined,
      appleIntervalMs: 0,
      deezerIntervalMs: 0,
      sources: { countries: ['fr'], artists: [], themes: [], extras: [] },
    });
    await builder.build();
    let rows = await db.select().from(onlineTracks);
    expect(rows.every((r) => r.deezerRank === null)).toBe(true);
    expect(await poolNeedsBuild(db, new Date())).toBe(true);
    quota = false;
    await builder.build();
    rows = await db.select().from(onlineTracks);
    expect(rows.every((r) => (r.deezerRank ?? 0) > 0)).toBe(true);
    expect(rows.find((r) => r.title === 'Flowers')!.deezerArtistId).toBe('77');
    expect(await poolNeedsBuild(db, new Date())).toBe(false);
    expect(await poolNeedsBuild(db, new Date(), builder.sourceKeys())).toBe(false);
    // Nouvelle source ajoutée (pays) : à compléter sans attendre la reconstruction hebdomadaire,
    // et seules les nouvelles sources sont parcourues.
    const calls: string[] = [];
    const more = createPoolBuilder(db, {
      fetch: (async (input: string | URL) => {
        calls.push(String(input));
        return base(input);
      }) as typeof fetch,
      sleep: async () => undefined,
      appleIntervalMs: 0,
      deezerIntervalMs: 0,
      sources: { countries: ['fr', 'us'], artists: [], themes: [], extras: [] },
    });
    expect(await poolNeedsBuild(db, new Date(), more.sourceKeys())).toBe(true);
    await more.build();
    const charts = calls.filter((u) => u.includes('rss.applemarketingtools.com'));
    expect(charts.length).toBe(1);
    expect(charts[0]).toContain('/us/');
    expect(await poolNeedsBuild(db, new Date(), more.sourceKeys())).toBe(false);
    await close();
  });

  it('raretés réparties selon la popularité du catalogue (pas toutes « Face B »)', async () => {
    const { db, close } = await createTestDb();
    await db.insert(onlineTracks).values(
      Array.from({ length: 200 }, (_, i) => ({ id: `r${i}`, title: `T${i}`, artist: `A${i}`, deezerRank: 400_000 + i * 1000, rarity: 'faceb' })),
    );
    await recomputeRaritiesIn(db);
    const rows = await db.select().from(onlineTracks);
    const count = (r: string) => rows.filter((x) => x.rarity === r).length;
    expect(count('legende')).toBe(6);
    expect(count('classique')).toBe(12);
    expect(count('tube')).toBe(22);
    expect(count('faceb')).toBeLessThan(100);
    // Le plus écouté est Légende.
    expect(rows.find((r) => r.id === 'r199')!.rarity).toBe('legende');
    await close();
  });

  it('artiste recherché : mot entier (Jul n’est pas Julien Doré)', () => {
    expect(sameArtist('JuL', 'Jul')).toBe(true);
    expect(sameArtist('Julien Doré', 'Jul')).toBe(false);
    expect(sameArtist('Damso & Hamza', 'Damso')).toBe(true);
  });

  it('clé de doublon', () => {
    expect(dedupeKey('Daft Punk feat. Pharrell', 'Get Lucky (Radio Edit)')).toBe(dedupeKey('Daft Punk', 'Get Lucky'));
  });
});
