import { DEMO_CATALOG_DATA } from '../apple-music/demoCatalogData.js';

/**
 * Sources du catalogue du mode en ligne (demande de Tim, 02/12/2026) : « très large, premier jet
 * des morceaux les plus écoutés, on en rajoutera au fur et à mesure ».
 *
 * POUR AJOUTER DES MORCEAUX : ajouter une ligne dans l'une des listes ci-dessous, puis relancer
 * `pnpm --filter @musicover/server pool:build` (ou attendre la reconstruction automatique, une
 * fois par semaine au démarrage du serveur). Rien n'est jamais supprimé : un morceau déjà gagné
 * reste dans les collections.
 */

/** Classements Apple Music « les plus écoutés » (100 titres par pays). */
export const CHART_COUNTRIES = ['fr', 'us', 'gb', 'be', 'ch', 'ca', 'de', 'es', 'it', 'br', 'mx', 'jp', 'kr', 'au', 'nl', 'se'] as const;

/** Artistes dont on prend les titres les plus populaires (recherche iTunes). */
export const ARTIST_SEEDS: readonly string[] = [
  ...DEMO_CATALOG_DATA.map(([artist]) => artist),
  // Ajouts : une ligne par artiste.
  'Ninho',
  'Damso',
  'SDM',
  'Tiakola',
  'Gazo',
  'Zola',
  'Theodora',
  'Gims',
  'Slimane',
  'Héléna',
  'Pierre Garnier',
  'Charlotte Cardin',
  'Gradur',
  'Booba',
  'Sch',
  'Niska',
  'Hamza',
  'The Kid LAROI',
  'Chappell Roan',
  'Benson Boone',
  'Teddy Swims',
  'Noah Kahan',
  'Zach Bryan',
  'Morgan Wallen',
  'Karol G',
  'Peso Pluma',
  'Feid',
  'Stray Kids',
  'BLACKPINK',
  'NewJeans',
  'Jung Kook',
];

export interface ThemeSeed {
  /** Clé stable (stockée en base) : ne jamais la renommer. */
  slug: string;
  label: string;
  /** Recherches iTunes, et filtre sur l'artiste, l'album ou le titre (expression régulière). */
  searches: Array<{ term: string; match: RegExp; limit?: number }>;
}

/** Collections thématiques. */
export const THEME_SEEDS: readonly ThemeSeed[] = [
  {
    slug: 'minecraft',
    label: 'Minecraft',
    searches: [
      { term: 'C418 Minecraft Volume Alpha', match: /minecraft/i },
      { term: 'C418 Minecraft Volume Beta', match: /minecraft/i },
      { term: 'Lena Raine Minecraft', match: /minecraft/i },
    ],
  },
  {
    slug: 'disney',
    label: 'Disney',
    searches: [
      { term: 'Disney Reine des Neiges', match: /disney|reine des neiges|frozen/i },
      { term: 'Disney Roi Lion', match: /disney|roi lion|lion king/i },
      { term: 'Encanto', match: /encanto/i },
      { term: 'Vaiana', match: /vaiana|moana/i },
      { term: 'Aladdin Disney', match: /aladdin/i },
    ],
  },
  {
    slug: 'noel',
    label: 'Noël',
    searches: [
      { term: 'Christmas hits', match: /christmas|noël|noel|xmas|santa|jingle|snow/i, limit: 50 },
      { term: 'Chansons de Noël', match: /noël|noel|christmas/i, limit: 50 },
    ],
  },
  {
    slug: 'jeux-video',
    label: 'Jeux vidéo',
    searches: [
      { term: 'The Legend of Zelda', match: /zelda/i },
      { term: 'Super Mario Bros', match: /mario/i },
      { term: 'Final Fantasy', match: /final fantasy/i },
      { term: 'Pokémon theme', match: /pok[eé]mon/i },
    ],
  },
];

/** Titres précis à ajouter (artiste + titre), recherchés un par un. */
export const EXTRA_TRACKS: ReadonlyArray<{ artist: string; title: string; theme?: string }> = [
  // Exemple : { artist: 'Stromae', title: 'Alors on danse' },
];
