import type { CatalogSong } from '@musicover/shared';
import { DEMO_CATALOG, FAKE_CATALOG, type CatalogEntry } from './fakeCatalog.js';
import { buildIndex, searchIndex } from './search.js';

/**
 * Module Apple Music (isolé du moteur de jeu).
 *
 * Pas de couche multi-provider : Apple Music est le seul fournisseur. Tant que les clés
 * Apple (Developer Program) ne sont pas configurées, un catalogue simulé est utilisé
 * (morceaux réels connus, métadonnées seulement). L'intégration réelle est ajoutée en phase 4
 * derrière cette même interface.
 */
export interface AppleMusicCatalog {
  /** demo : catalogue de démonstration hors ligne ; itunes / apple-music : catalogue Apple réel. */
  readonly mode: 'demo' | 'itunes' | 'apple-music';
  /** Recherche titre / artiste / album. Les morceaux sans extrait sont exclus. */
  search(term: string, limit?: number): Promise<CatalogSong[]>;
  /** Relit un morceau par identifiant (le serveur ne fait jamais confiance aux métadonnées client). */
  getSong(catalogId: string): Promise<CatalogEntry | null>;
  /**
   * Photo d'un artiste (profil : artistes favoris). Seule l'Apple Music API la fournit ;
   * iTunes Search et la démo n'en ont pas (le client affiche alors les pochettes de l'artiste).
   */
  getArtistImage?(artistName: string): Promise<string | null>;
  /**
   * Lien public du morceau sur Apple Music (mini logo cliquable pendant la partie).
   * Absent ou null en démonstration : l'interface affiche alors le logo sans lien.
   */
  songUrl?(catalogId: string): string | null;
}

/**
 * Lien de la page d'un morceau sur Apple Music, construit à partir de son identifiant de catalogue
 * (les identifiants iTunes Search et Apple Music API sont les mêmes). Pas d'appel réseau.
 * null si l'identifiant n'est pas un identifiant Apple (démonstration, tests).
 */
export function appleMusicSongUrl(catalogId: string, storefront = 'fr'): string | null {
  if (!/^\d{1,15}$/.test(catalogId)) return null;
  const sf = /^[a-z]{2}$/i.test(storefront) ? storefront.toLowerCase() : 'fr';
  return `https://music.apple.com/${sf}/song/${catalogId}`;
}

export function toCatalogSong(e: CatalogEntry): CatalogSong {
  return {
    catalogId: e.catalogId,
    title: e.title,
    artistName: e.artistName,
    albumName: e.albumName,
    artworkUrl: e.artworkUrl,
    previewDurationMs: e.previewDurationMs,
  };
}

export const MAX_SEARCH_RESULTS = 25;

/** Catalogue simulé : démonstration (morceaux réels) puis morceaux fictifs utilisés par les tests. */
export function createSimulatedCatalog(
  entries: readonly CatalogEntry[] = [...DEMO_CATALOG, ...FAKE_CATALOG],
): AppleMusicCatalog {
  // Les morceaux sans extrait sont masqués dès l'indexation.
  const index = buildIndex(entries.filter((e) => e.previewUrl !== null));
  const byId = new Map(entries.map((e) => [e.catalogId, e]));
  return {
    mode: 'demo',
    async search(term, limit = MAX_SEARCH_RESULTS) {
      return searchIndex(index, term, Math.min(limit, MAX_SEARCH_RESULTS)).map(toCatalogSong);
    },
    async getSong(catalogId) {
      return byId.get(catalogId) ?? null;
    },
  };
}
