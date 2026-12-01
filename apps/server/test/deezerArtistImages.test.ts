import { describe, expect, it, vi } from 'vitest';
import { artistImageSource } from '../src/app.js';
import { createSimulatedCatalog } from '../src/apple-music/catalog.js';
import { createDeezerArtistImages, pickDeezerImage } from '../src/artists/deezerArtistImages.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const LIST = [
  { name: 'Stromae Tribute', picture_big: 'https://cdn-images.dzcdn.net/images/artist/bad/500x500.jpg' },
  { name: 'STROMAÉ', picture_big: 'https://cdn-images.dzcdn.net/images/artist/abc/500x500.jpg' },
  { name: 'Inconnu', picture_big: 'https://cdn-images.dzcdn.net/images/artist//500x500-000000-80-0-0.jpg' },
];

describe('photos d’artistes Deezer', () => {
  it('nom exact (casse et accents ignorés), image générique ignorée', () => {
    expect(pickDeezerImage(LIST, 'Stromae')).toBe('https://cdn-images.dzcdn.net/images/artist/abc/500x500.jpg');
    expect(pickDeezerImage(LIST, 'Inconnu')).toBeNull();
    expect(pickDeezerImage(LIST, 'Angèle')).toBeNull();
    expect(pickDeezerImage([{ name: 'X', picture_big: 'http://pas-https/x.jpg' }], 'X')).toBeNull();
  });

  it('cache 24 h, requêtes simultanées regroupées, échec mis en attente 5 min', async () => {
    let t = 0;
    let fail = false;
    const fetchMock = vi.fn(async (_url: string | URL | Request) => (fail ? json({}, 503) : json({ data: LIST })));
    const lookup = createDeezerArtistImages({ fetch: fetchMock as unknown as typeof fetch, now: () => t });
    const [a, b] = await Promise.all([lookup('Stromae'), lookup('stromae')]);
    expect(a).toBe(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://api.deezer.com/search/artist?q=Stromae&limit=5');

    fail = true;
    expect(await lookup('Angèle')).toBeNull();
    expect(await lookup('Angèle')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fail = false;
    t += 6 * 60_000;
    expect(await lookup('Angèle')).toBeNull(); // nouvelle tentative : pas dans la liste
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(await lookup('Stromae')).not.toBeNull(); // toujours en cache
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('catalogue de démo : pas de photo (hors ligne)', () => {
    expect(artistImageSource(createSimulatedCatalog())).toBeUndefined();
  });
});
