import { describe, expect, it } from 'vitest';
import { createSimulatedCatalog } from '../src/apple-music/catalog.js';
import { DEMO_CATALOG } from '../src/apple-music/fakeCatalog.js';
import { allowedTypos, levenshtein, normalizeText } from '../src/apple-music/search.js';

const catalog = createSimulatedCatalog();
const titles = async (q: string) => (await catalog.search(q)).map((s) => `${s.artistName} — ${s.title}`);

describe('catalogue de démonstration', () => {
  it('contient plusieurs centaines de morceaux réels, francophones et internationaux', () => {
    expect(DEMO_CATALOG.length).toBeGreaterThanOrEqual(300);
    const artists = new Set(DEMO_CATALOG.map((s) => s.artistName));
    for (const a of ['Stromae', 'Angèle', 'Aya Nakamura', 'Édith Piaf', 'Queen', 'Beyoncé', 'Billie Eilish', 'ABBA']) {
      expect(artists).toContain(a);
    }
    expect(new Set(DEMO_CATALOG.map((s) => s.catalogId)).size).toBe(DEMO_CATALOG.length);
  });

  it('aucun audio ni pochette réels', () => {
    for (const s of DEMO_CATALOG) {
      expect(s.artworkUrl).toBeNull();
      if (s.previewUrl) expect(s.previewUrl).toMatch(/^fake-preview:\/\//);
    }
  });
});

describe('recherche tolérante', () => {
  it('normalise casse, accents et ponctuation', () => {
    expect(normalizeText('Édith PIAF')).toBe('edith piaf');
    expect(normalizeText("Don't Stop Me Now")).toBe('don t stop me now');
    expect(normalizeText('AC/DC')).toBe('ac dc');
  });

  it('insensible à la casse et aux accents', async () => {
    expect((await titles('beyonce'))[0]).toMatch(/^Beyoncé/);
    expect((await titles('ANGELE'))[0]).toMatch(/^Angèle/);
    expect(await titles('edith piaf')).toContain('Édith Piaf — La vie en rose');
  });

  it('correspondance partielle par mots, dans le désordre', async () => {
    expect((await titles('bohemian'))[0]).toBe('Queen — Bohemian Rhapsody');
    expect(await titles('queen champions')).toContain('Queen — We Are the Champions');
    expect((await titles('stro'))[0]).toMatch(/^Stromae/);
    expect(await titles('papaou')).toContain('Stromae — Papaoutai');
  });

  it('cherche aussi dans l’album', async () => {
    expect(await titles('racine carree')).toContain('Stromae — Formidable');
  });

  it('tolère une faute légère', async () => {
    expect(levenshtein('stromea', 'stromae', 2)).toBe(2);
    expect(allowedTypos('abc')).toBe(0);
    expect((await titles('beyonse'))[0]).toMatch(/^Beyoncé/);
    expect(await titles('michael jakson')).toContain('Michael Jackson — Billie Jean');
    expect(await titles('daft punck')).toContain('Daft Punk — Get Lucky');
  });

  it('classe par pertinence : correspondance exacte d’abord', async () => {
    expect((await titles('thriller'))[0]).toBe('Michael Jackson — Thriller');
    expect((await titles('adele hello'))[0]).toBe('Adele — Hello');
  });

  it('limite à 25 résultats', async () => {
    expect((await catalog.search('a')).length).toBeLessThanOrEqual(25);
    expect((await catalog.search('the')).length).toBe(25);
  });

  it('masque les morceaux sans extrait', async () => {
    expect(await titles('radio ga ga')).not.toContain('Queen — Radio Ga Ga');
  });

  it('aucun résultat pour une recherche sans rapport', async () => {
    expect(await catalog.search('zzqxw')).toEqual([]);
    expect(await catalog.search('   ')).toEqual([]);
  });
});
