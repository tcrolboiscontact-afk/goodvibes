import { musicStyleOf, workNames } from '@musicover/shared';
import type { OnlineTrackRow } from '../db/schema.js';
import { GAME_SEEDS } from './poolSources.js';

/** Thèmes d'œuvres (jeu vidéo, film, série, animé) : le nom de l'œuvre débloque la carte. */
const WORK_THEMES = new Set(['jeux-video', 'minecraft', 'films-series', 'anime', 'disney']);

export function isWorkTrack(t: Pick<OnlineTrackRow, 'themes' | 'genre'>): boolean {
  if (t.themes.some((x) => WORK_THEMES.has(x))) return true;
  const style = musicStyleOf(t.genre, t.themes);
  return style === 'jeux-video' || style === 'films';
}

/**
 * Univers qui a sa propre répartition des raretés (choix de Tim, 02/12/2026) : jeux vidéo, ou
 * films & séries (animés et Disney compris). null : catalogue général.
 */
export function rarityUniverse(t: Pick<OnlineTrackRow, 'themes' | 'genre'>): 'jeux-video' | 'films' | null {
  if (t.themes.includes('jeux-video') || t.themes.includes('minecraft')) return 'jeux-video';
  if (t.themes.some((x) => x === 'films-series' || x === 'anime' || x === 'disney')) return 'films';
  const style = musicStyleOf(t.genre, t.themes);
  return style === 'jeux-video' || style === 'films' ? style : null;
}

/**
 * Noms d'œuvre acceptés pour un morceau (demande de Tim, 02/12/2026) : nom de l'album sans
 * mentions de bande originale, plus le nom du jeu vidéo reconnu dans nos sources (« Zelda »).
 */
export function workNamesOf(t: Pick<OnlineTrackRow, 'themes' | 'genre' | 'album' | 'title' | 'artist'>): string[] {
  if (!isWorkTrack(t)) return [];
  const text = `${t.album ?? ''} ${t.title} ${t.artist}`;
  const games = GAME_SEEDS.filter((g) => g.match.test(text)).map((g) => g.label);
  if (t.themes.includes('minecraft')) games.push('Minecraft');
  return workNames(t.album, games);
}
