/**
 * Catalogue SIMULÉ pour le développement et les tests, tant que les clés Apple Music
 * ne sont pas disponibles. Artistes et titres fictifs. Il reproduit le comportement
 * attendu du catalogue Apple (morceaux sans extrait inclus, pour tester leur masquage).
 */
import { DEMO_CATALOG_DATA, DEMO_WITHOUT_PREVIEW } from './demoCatalogData.js';

export interface CatalogEntry {
  catalogId: string;
  title: string;
  artistName: string;
  albumName: string;
  releaseYear?: number;
  artworkUrl: string | null;
  /** null = pas d'extrait exploitable. */
  previewUrl: string | null;
  previewDurationMs: number | null;
}

const ARTISTS = [
  ['Les Lunes Rousses', ['Néon sur la Seine', 'Minuit Velours', 'Boulevard Écarlate', 'Ciel de Craie']],
  ['Kaya Mendel', ['Paper Satellites', 'Slow Comet', 'Blue Arcade', 'Weightless']],
  ['Orchestre Fantôme', ['Valse des Ombres', 'Le Bal Inversé', 'Rêverie 23', 'Nocturne en Fer']],
  ['DJ Polaroid', ['Flashback Tropical', 'Disco Glacier', 'Mirage FM', 'Sunset Loop']],
  ['Margaux & les Sirènes', ['Marée Haute', 'Écume', 'Phare Perdu', 'Corail']],
  ['The Velvet Turbines', ['Electric Sunday', 'Rust & Roses', 'Highway Hymn', 'Gasoline Moon']],
  ['Nina Okafor', ['Golden Hour', 'Lagos Rain', 'Hummingbird', 'Ember']],
  ['Collectif Bascule', ['Tout Recommencer', 'Funambule', 'Contrepoids', 'Le Grand Saut']],
  ['Yuki Arcadia', ['Pixel Heart', 'Neon Sakura', 'Last Train Home', 'Cloud Garden']],
  ['Brass Comète', ['Fanfare Lunaire', 'Trompette Cosmique', 'Défilé Stellaire', 'Big Bang Boogie']],
  ['Solène Varga', ['Lettre Ouverte', 'Ma Petite Tempête', 'Café Serré', 'Septembre']],
  ['Rocco Sapphire', ['Dance Machine', 'Mirrorball', 'Saturday Fever', 'Groove Elevator']],
] as const;

function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
}

export const FAKE_CATALOG: readonly CatalogEntry[] = ARTISTS.flatMap(([artist, titles], ai) =>
  titles.map((title, ti) => {
    const n = ai * 10 + ti;
    // Un morceau sur sept n'a pas d'extrait : il doit être masqué à la recherche.
    const hasPreview = n % 7 !== 3;
    return {
      catalogId: `fake.${n}`,
      title,
      artistName: artist,
      albumName: `${artist} — ${ti < 2 ? 'Volume I' : 'Volume II'}`,
      artworkUrl: null,
      previewUrl: hasPreview ? `fake-preview://${slug(artist)}/${slug(title)}` : null,
      // Durée d'extrait variable (Apple fournit en général ~30 s, ne pas la présumer).
      previewDurationMs: hasPreview ? 29_000 + (n % 4) * 500 : null,
    };
  }),
);

/**
 * Catalogue de démonstration : morceaux réels et connus (métadonnées seulement, aucun audio,
 * pochette générée localement côté client). Quelques titres sont volontairement sans extrait.
 */
export const DEMO_CATALOG: readonly CatalogEntry[] = DEMO_CATALOG_DATA.flatMap(([artist, songs]) =>
  songs.map(([title, album, year]) => ({ artist, title, album, year })),
).map(({ artist, title, album, year }, n) => {
  const hasPreview = !DEMO_WITHOUT_PREVIEW.has(`${artist}|${title}`);
  return {
    catalogId: `demo.${n}`,
    title,
    artistName: artist,
    albumName: album,
    releaseYear: year,
    artworkUrl: null,
    previewUrl: hasPreview ? `fake-preview://demo/${n}` : null,
    previewDurationMs: hasPreview ? 29_000 + (n % 5) * 400 : null,
  };
});
