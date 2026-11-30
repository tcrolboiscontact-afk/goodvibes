import type { CatalogSong } from '@musicover/shared';
import { FAKE_CATALOG, type CatalogEntry } from './fakeCatalog.js';

/**
 * Module Apple Music (isolé du moteur de jeu).
 *
 * Pas de couche multi-provider : Apple Music est le seul fournisseur. Tant que les clés
 * Apple (Developer Program) ne sont pas configurées, un catalogue simulé est utilisé.
 * L'intégration réelle est ajoutée en phase 4 derrière cette même interface.
 */
export interface AppleMusicCatalog {
  readonly mode: 'simulated' | 'apple';
  /** Recherche titre / artiste / album. Les morceaux sans extrait sont exclus. */
  search(term: string, limit?: number): Promise<CatalogSong[]>;
  /** Relit un morceau par identifiant (le serveur ne fait jamais confiance aux métadonnées client). */
  getSong(catalogId: string): Promise<CatalogEntry | null>;
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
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

export function createSimulatedCatalog(entries: readonly CatalogEntry[] = FAKE_CATALOG): AppleMusicCatalog {
  return {
    mode: 'simulated',
    async search(term, limit = 25) {
      const words = normalize(term).split(/\s+/).filter(Boolean);
      return entries
        .filter((e) => e.previewUrl !== null)
        .filter((e) => {
          const hay = normalize(`${e.title} ${e.artistName} ${e.albumName}`);
          return words.every((w) => hay.includes(w));
        })
        .slice(0, limit)
        .map(toCatalogSong);
    },
    async getSong(catalogId) {
      return entries.find((e) => e.catalogId === catalogId) ?? null;
    },
  };
}
