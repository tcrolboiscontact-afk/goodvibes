import { CARD_RARITIES, collectionReward, isCardRarity, musicStyleLabel, musicStyleOf, normalizeText, type CardView, type CollectionKind, type OwnedCard } from '@musicover/shared';
import type { OnlineTrackRow } from '../db/schema.js';
import { THEME_SEEDS } from './poolSources.js';

/**
 * Collections générées automatiquement depuis le catalogue (demande de Tim, 02/12/2026) :
 * par artiste, par album, par thème (Minecraft, Disney…) et par genre.
 * PROPOSITION : tailles minimales ci-dessous (une collection de 2 morceaux n'a pas d'intérêt).
 */
export const COLLECTION_MIN_SIZE: Record<CollectionKind, number> = { artist: 4, album: 4, theme: 3, genre: 8 };

export interface Collection {
  key: string;
  kind: CollectionKind;
  name: string;
  subtitle: string | null;
  trackIds: string[];
}

const slug = (s: string) => normalizeText(s).replace(/ /g, '-').slice(0, 60);

/** Rend la main au serveur (requêtes, contrôle de santé de Render) pendant un long calcul. */
const yieldLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Artiste principal (avant « feat. », « & », « , ») : « Damso & Hamza » range la carte chez Damso. */
const mainName = (artist: string) => (artist.split(/,|&| feat\.? | ft\.? | x /i)[0] ?? artist).trim();

export function buildCollections(tracks: readonly OnlineTrackRow[]): Collection[] {
  const b = collectionBuilder();
  for (const t of tracks) b.spell(t);
  for (const t of tracks) b.add(t);
  return b.finish();
}

/**
 * Même calcul, découpé : le catalogue compte des dizaines de milliers de morceaux et le serveur
 * gratuit (Render) est lent ; sans pause, le contrôle de santé échoue et le serveur est relancé.
 */
export async function buildCollectionsAsync(tracks: readonly OnlineTrackRow[], chunk = 1000): Promise<Collection[]> {
  const b = collectionBuilder();
  for (let i = 0; i < tracks.length; i++) {
    b.spell(tracks[i]!);
    if (i % chunk === chunk - 1) await yieldLoop();
  }
  for (let i = 0; i < tracks.length; i++) {
    b.add(tracks[i]!);
    if (i % chunk === chunk - 1) await yieldLoop();
  }
  return b.finish();
}

function collectionBuilder() {
  const groups = new Map<string, Collection>();
  const spelling = new Map<string, string>();
  const themeLabels = new Map(THEME_SEEDS.map((s) => [s.slug, s.label]));
  const push = (key: string, kind: CollectionKind, name: string, subtitle: string | null, trackId: string) => {
    let g = groups.get(key);
    if (!g) {
      g = { key, kind, name, subtitle, trackIds: [] };
      groups.set(key, g);
    }
    g.trackIds.push(trackId);
  };
  return {
    spell(t: OnlineTrackRow) {
      const main = mainName(t.artist);
      const key = slug(main);
      if (!spelling.has(key) || main === t.artist) spelling.set(key, main);
    },
    add(t: OnlineTrackRow) {
      const main = mainName(t.artist);
      const key = slug(main);
      push(`artist:${key}`, 'artist', spelling.get(key) ?? t.artist, null, t.id);
      // Albums : pas de compilations « Various Artists » ni de singles isolés (taille minimale).
      if (t.album && t.albumId && !/various artists|artistes divers|compilation/i.test(t.album)) push(`album:${t.albumId}`, 'album', t.album, main, t.id);
      for (const theme of t.themes) push(`theme:${theme}`, 'theme', themeLabels.get(theme) ?? theme, null, t.id);
      const style = musicStyleOf(t.genre, t.themes);
      if (style !== 'autres') push(`genre:${style}`, 'genre', musicStyleLabel(style), null, t.id);
    },
    finish(): Collection[] {
      const order: CollectionKind[] = ['theme', 'artist', 'album', 'genre'];
      return [...groups.values()]
        .filter((g) => g.trackIds.length >= COLLECTION_MIN_SIZE[g.kind])
        .sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind) || x.name.localeCompare(y.name, 'fr'));
    },
  };
}

export function toCardView(t: OnlineTrackRow): CardView {
  return {
    trackId: t.id,
    title: t.title,
    artist: t.artist,
    album: t.album,
    artworkUrl: t.artworkUrl,
    genre: t.genre,
    style: musicStyleOf(t.genre, t.themes),
    releaseYear: t.releaseYear,
    rarity: isCardRarity(t.rarity) ? t.rarity : CARD_RARITIES[0],
    popularity: t.deezerRank && t.deezerRank > 0 ? t.deezerRank : null,
    appleMusicUrl: t.appleMusicUrl,
    artistFans: t.artistFans !== null && t.artistFans >= 0 ? t.artistFans : null,
  };
}

export function toOwnedCard(t: OnlineTrackRow, count: number, firstFoundAt: Date): OwnedCard {
  return { ...toCardView(t), count, firstFoundAt: firstFoundAt.toISOString() };
}

export { collectionReward };
