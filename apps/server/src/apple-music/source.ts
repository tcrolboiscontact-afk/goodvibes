import { createAppleMusicApiCatalog, type AppleMusicCredentials } from './appleMusicApi.js';
import { createSimulatedCatalog, type AppleMusicCatalog } from './catalog.js';
import { createItunesCatalog } from './itunesCatalog.js';

/** Source des morceaux (une seule intégration Apple, deux points d'accès + démo hors ligne). */
export const MUSIC_SOURCES = ['itunes', 'apple-music', 'demo'] as const;
export type MusicSource = (typeof MUSIC_SOURCES)[number];

export interface MusicSourceConfig {
  /** Source demandée explicitement (MUSIC_SOURCE), sinon choix automatique. */
  musicSource?: MusicSource;
  apple?: AppleMusicCredentials;
}

/**
 * Choix de la source : MUSIC_SOURCE si défini ; sinon Apple Music API si les identifiants Apple
 * sont présents ; sinon iTunes Search.
 */
export function resolveMusicSource(cfg: MusicSourceConfig): MusicSource {
  if (cfg.musicSource) return cfg.musicSource;
  return cfg.apple ? 'apple-music' : 'itunes';
}

export function createCatalog(cfg: MusicSourceConfig): AppleMusicCatalog {
  const source = resolveMusicSource(cfg);
  if (source === 'demo') return createSimulatedCatalog();
  if (source === 'apple-music') {
    if (!cfg.apple) {
      throw new Error('MUSIC_SOURCE=apple-music exige APPLE_TEAM_ID, APPLE_KEY_ID et APPLE_PRIVATE_KEY_PATH');
    }
    return createAppleMusicApiCatalog({ credentials: cfg.apple });
  }
  return createItunesCatalog();
}
