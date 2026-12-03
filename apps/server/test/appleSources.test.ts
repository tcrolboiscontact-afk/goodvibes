import { generateKeyPairSync, verify } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createAppleMusicApiCatalog, createDeveloperToken, mapAppleSong, pickArtistImage } from '../src/apple-music/appleMusicApi.js';
import { createItunesCatalog, enlargeArtwork, mapItunesTrack } from '../src/apple-music/itunesCatalog.js';
import { createCatalog, resolveMusicSource } from '../src/apple-music/source.js';
import { DomainError } from '../src/errors.js';

/** Réponse iTunes Search factice (aucun appel réseau dans les tests). */
const ITUNES_RESULTS = {
  resultCount: 3,
  results: [
    {
      wrapperType: 'track',
      kind: 'song',
      trackId: 1440841766,
      trackName: 'Papaoutai',
      artistName: 'Stromae',
      collectionName: 'Racine carrée',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/x/source/100x100bb.jpg',
      previewUrl: 'https://audio-ssl.itunes.apple.com/preview/a.m4a',
    },
    { wrapperType: 'track', kind: 'song', trackId: 2, trackName: 'Sans extrait', artistName: 'X' },
    {
      wrapperType: 'track',
      kind: 'music-video',
      trackId: 3,
      trackName: 'Clip',
      artistName: 'Stromae',
      previewUrl: 'https://video.example/clip.m4v',
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const err = (code: string) => (e: unknown) => e instanceof DomainError && e.code === code;

describe('source des morceaux', () => {
  it('MUSIC_SOURCE explicite, sinon Apple Music si identifiants, sinon iTunes', () => {
    const apple = { teamId: 'T', keyId: 'K', privateKeyPath: '/x.p8' };
    expect(resolveMusicSource({})).toBe('itunes');
    expect(resolveMusicSource({ apple })).toBe('apple-music');
    expect(resolveMusicSource({ musicSource: 'demo', apple })).toBe('demo');
    expect(createCatalog({ musicSource: 'demo' }).mode).toBe('demo');
    expect(() => createCatalog({ musicSource: 'apple-music' })).toThrow(/APPLE_TEAM_ID/);
  });
});

describe('iTunes Search', () => {
  it('mappe les champs : trackId, pochette 300×300, extrait ; filtre sans extrait et non-chansons', () => {
    expect(enlargeArtwork('https://a/b/100x100bb.jpg')).toBe('https://a/b/300x300bb.jpg');
    expect(enlargeArtwork(undefined)).toBeNull();
    const e = mapItunesTrack(ITUNES_RESULTS.results[0]!);
    expect(e).toMatchObject({
      catalogId: '1440841766',
      title: 'Papaoutai',
      artistName: 'Stromae',
      albumName: 'Racine carrée',
      artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music/x/source/300x300bb.jpg',
      previewDurationMs: null,
    });
    expect(mapItunesTrack(ITUNES_RESULTS.results[1]!)).toBeNull();
    expect(mapItunesTrack(ITUNES_RESULTS.results[2]!)).toBeNull();
  });

  it('appelle l’API avec les bons paramètres, met en cache et relit sans rappeler Apple', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request) => jsonResponse(ITUNES_RESULTS));
    const cat = createItunesCatalog({ fetch: fetchMock as unknown as typeof fetch });
    const res = await cat.search('Stromae');
    expect(res.map((r) => r.catalogId)).toEqual(['1440841766']);
    const url = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(url.origin + url.pathname).toBe('https://itunes.apple.com/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      term: 'Stromae',
      country: 'FR',
      media: 'music',
      entity: 'song',
      limit: '25',
    });
    await cat.search('  stromae ');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await cat.getSong('1440841766'))?.previewUrl).toMatch(/preview/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('le cache expire', async () => {
    let t = 0;
    const fetchMock = vi.fn(async () => jsonResponse(ITUNES_RESULTS));
    const cat = createItunesCatalog({ fetch: fetchMock as unknown as typeof fetch, now: () => t, cacheTtlMs: 1000 });
    await cat.search('stromae');
    t = 1500;
    await cat.search('stromae');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('getSong inconnu : lookup par identifiant', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request) => jsonResponse(ITUNES_RESULTS));
    const cat = createItunesCatalog({ fetch: fetchMock as unknown as typeof fetch });
    expect((await cat.getSong('1440841766'))?.title).toBe('Papaoutai');
    expect(String(fetchMock.mock.calls[0]![0])).toContain('/lookup?id=1440841766');
    expect(await cat.getSong('pas-un-id')).toBeNull();
  });

  it('limite de débit côté serveur', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ results: [] }));
    const cat = createItunesCatalog({ fetch: fetchMock as unknown as typeof fetch, maxRequestsPerMinute: 2, now: () => 0 });
    await cat.search('a1');
    await cat.search('a2');
    await expect(cat.search('a3')).rejects.toSatisfy(err('CATALOG_RATE_LIMITED'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('file d’attente : au-delà du quota, l’appel attend son tour (20 s max)', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ results: [] }));
    let t = 0;
    const waits: number[] = [];
    const cat = createItunesCatalog({
      fetch: fetchMock as unknown as typeof fetch,
      maxRequestsPerMinute: 2,
      now: () => t,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    await cat.search('b1');
    t = 45_000;
    await cat.search('b2');
    t = 50_000;
    await cat.search('b3'); // créneau libre à 60 s : 10 s d'attente
    expect(waits).toEqual([10_000]);
    await expect(cat.search('b4')).rejects.toSatisfy(err('CATALOG_RATE_LIMITED')); // créneau à 105 s : trop loin
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('messages clairs : quota Apple et réseau', async () => {
    const quota = createItunesCatalog({ fetch: (async () => new Response('', { status: 403 })) as unknown as typeof fetch });
    await expect(quota.search('x')).rejects.toSatisfy(err('CATALOG_RATE_LIMITED'));
    const down = createItunesCatalog({
      fetch: (async () => {
        throw new TypeError('fetch failed');
      }) as unknown as typeof fetch,
    });
    await expect(down.search('x')).rejects.toSatisfy(err('CATALOG_UNAVAILABLE'));
  });
});

describe('Apple Music API (préparée, inactive sans identifiants)', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

  it('jeton développeur JWT ES256 valide (kid, iss, exp)', () => {
    const token = createDeveloperToken({ teamId: 'TEAM123', keyId: 'KEY456', privateKey }, 1_000_000, 3600);
    const [h, p, s] = token.split('.');
    expect(JSON.parse(Buffer.from(h!, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'KEY456' });
    expect(JSON.parse(Buffer.from(p!, 'base64url').toString())).toEqual({ iss: 'TEAM123', iat: 1_000_000, exp: 1_003_600 });
    const ok = verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s!, 'base64url'));
    expect(ok).toBe(true);
  });

  it('recherche catalog/fr/search avec le jeton, mappe pochette et extrait', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'musicover-'));
    const keyPath = join(dir, 'AuthKey_TEST.p8');
    writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      jsonResponse({
        results: {
          songs: {
            data: [
              {
                id: '1440841766',
                attributes: {
                  name: 'Papaoutai',
                  artistName: 'Stromae',
                  albumName: 'Racine carrée',
                  artwork: { url: 'https://is1.mzstatic.com/x/{w}x{h}bb.jpg' },
                  previews: [{ url: 'https://audio.example/p.m4a' }],
                },
              },
              { id: '2', attributes: { name: 'Sans extrait', artistName: 'X', previews: [] } },
            ],
          },
        },
      }),
    );
    const cat = createAppleMusicApiCatalog({
      credentials: { teamId: 'TEAM123', keyId: 'KEY456', privateKeyPath: keyPath },
      fetch: fetchMock as unknown as typeof fetch,
    });
    const res = await cat.search('stromae');
    expect(res).toEqual([
      expect.objectContaining({ catalogId: '1440841766', artworkUrl: 'https://is1.mzstatic.com/x/300x300bb.jpg' }),
    ]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('https://api.music.apple.com/v1/catalog/fr/search?term=stromae&types=songs');
    expect((init!.headers as Record<string, string>).authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(mapAppleSong({ id: '9' })).toBeNull();
  });

  it('photo d’artiste : nom exact (casse et accents ignorés), mise en cache, null en cas d’erreur', async () => {
    const list = [
      { id: '1', attributes: { name: 'Stromae Tribute', artwork: { url: 'https://img/bad/{w}x{h}.jpg' } } },
      { id: '2', attributes: { name: 'STROMAÉ', artwork: { url: 'https://img/ok/{w}x{h}.jpg' } } },
    ];
    expect(pickArtistImage(list, 'Stromae')).toBe('https://img/ok/400x400.jpg');
    expect(pickArtistImage(list, 'Angèle')).toBeNull();

    const dir = mkdtempSync(join(tmpdir(), 'musicover-'));
    const keyPath = join(dir, 'AuthKey_TEST.p8');
    writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    let fail = false;
    const fetchMock = vi.fn(async (_url: string | URL | Request) =>
      fail ? jsonResponse({}, 500) : jsonResponse({ results: { artists: { data: list } } }),
    );
    const cat = createAppleMusicApiCatalog({
      credentials: { teamId: 'T', keyId: 'K', privateKeyPath: keyPath },
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(await cat.getArtistImage!('Stromae')).toBe('https://img/ok/400x400.jpg');
    expect(await cat.getArtistImage!('stromae')).toBe('https://img/ok/400x400.jpg');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toContain('types=artists');
    fail = true;
    expect(await cat.getArtistImage!('Angèle')).toBeNull();
  });
});

describe('lien Apple Music du morceau', () => {
  it('construit la page du morceau depuis l’identifiant Apple', async () => {
    const { appleMusicSongUrl } = await import('../src/apple-music/catalog.js');
    expect(appleMusicSongUrl('1440841766')).toBe('https://music.apple.com/fr/song/1440841766');
    expect(appleMusicSongUrl('1440841766', 'US')).toBe('https://music.apple.com/us/song/1440841766');
  });

  it('pas de lien hors catalogue Apple (démo, tests, identifiant douteux)', async () => {
    const { appleMusicSongUrl, createSimulatedCatalog } = await import('../src/apple-music/catalog.js');
    expect(appleMusicSongUrl('fake.3')).toBeNull();
    expect(appleMusicSongUrl('12/../x')).toBeNull();
    expect(appleMusicSongUrl('')).toBeNull();
    expect(createSimulatedCatalog().songUrl?.('1440841766') ?? null).toBeNull();
  });

  it('le catalogue iTunes fournit le lien selon son pays', () => {
    const cat = createItunesCatalog({ fetch: vi.fn(), country: 'FR' });
    expect(cat.songUrl?.('1440841766')).toBe('https://music.apple.com/fr/song/1440841766');
  });
});
