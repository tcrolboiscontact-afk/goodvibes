/**
 * Historique et statistiques d'un compte (demande de Tim, 01/12/2026).
 *
 * En fin de partie, le serveur calcule pour chaque joueur connecté à un compte un instantané
 * (`PlayerGameRecord`) ; la page de compte agrège ces instantanés (`computeAccountStats`).
 * Mêmes conventions que les statistiques de fin de partie : les manches passées sont exclues,
 * le vote du propriétaire ne compte pas, un vote non confirmé est une mauvaise réponse.
 */
import type { StatKey } from './stats.js';

export interface HistoryRoundInput {
  ownerId: string;
  skipped: boolean;
  /** Votes confirmés, leurre du propriétaire exclu : votant → joueur désigné. */
  confirmedVotes: ReadonlyMap<string, string>;
  song: { catalogId: string; title: string; artistName: string; artworkUrl: string | null };
}

export interface PlayerSongRecord {
  catalogId: string;
  title: string;
  artistName: string;
  artworkUrl: string | null;
  skipped: boolean;
  /** Votes des autres joueurs ayant trouvé le propriétaire. */
  foundCount: number;
  /** Votes possibles des autres joueurs (0 si la manche a été passée). */
  voterCount: number;
}

export interface PlayerGameFacts {
  roundsPlayed: number;
  correctGuesses: number;
  guessOpportunities: number;
  timesFound: number;
  timesFoundPossible: number;
  songs: PlayerSongRecord[];
}

/** Faits de jeu d'un participant, calculés à partir des manches de la partie. */
export function computePlayerGameFacts(
  playerId: string,
  participantIds: readonly string[],
  rounds: readonly HistoryRoundInput[],
): PlayerGameFacts {
  const facts: PlayerGameFacts = {
    roundsPlayed: rounds.filter((r) => !r.skipped).length,
    correctGuesses: 0,
    guessOpportunities: 0,
    timesFound: 0,
    timesFoundPossible: 0,
    songs: [],
  };
  for (const r of rounds) {
    const voters = participantIds.filter((id) => id !== r.ownerId);
    if (r.ownerId === playerId) {
      const found = r.skipped ? 0 : voters.filter((id) => r.confirmedVotes.get(id) === playerId).length;
      const possible = r.skipped ? 0 : voters.length;
      facts.timesFound += found;
      facts.timesFoundPossible += possible;
      facts.songs.push({ ...r.song, skipped: r.skipped, foundCount: found, voterCount: possible });
    } else if (!r.skipped && voters.includes(playerId)) {
      facts.guessOpportunities++;
      if (r.confirmedVotes.get(playerId) === r.ownerId) facts.correctGuesses++;
    }
  }
  return facts;
}

/** Instantané d'une partie tel que stocké pour un compte. */
export interface PlayerGameRecord extends PlayerGameFacts {
  finishedAt: Date;
  mode: 'BASIC' | 'ADULT';
  malicious: boolean;
  wasHost: boolean;
  playerCount: number;
  score: number;
  /** Rang « compétition » (1 = gagnant, ex aequo possibles). */
  rank: number;
  awards: StatKey[];
}

export interface RankedCount {
  name: string;
  count: number;
}

/** Artiste favori : pochettes de ses morceaux apportés (repli visuel) et photo si la source en fournit une. */
export interface TopArtist extends RankedCount {
  /** Pochettes distinctes des morceaux apportés de cet artiste (4 au plus, les plus fréquentes d'abord). */
  artworkUrls: string[];
  /** Photo de l'artiste, renseignée par le serveur quand le catalogue Apple Music la fournit. */
  imageUrl: string | null;
}

export interface SongCount {
  catalogId: string;
  title: string;
  artistName: string;
  artworkUrl: string | null;
  count: number;
}

export interface HiddenSong {
  title: string;
  artistName: string;
  artworkUrl: string | null;
  foundCount: number;
  voterCount: number;
}

export interface RecentGame {
  finishedAt: string;
  playerCount: number;
  rank: number;
  score: number;
  won: boolean;
  correctGuesses: number;
  guessOpportunities: number;
  mode: 'BASIC' | 'ADULT';
  /** Pochettes des morceaux apportés pendant cette partie. */
  artworkUrls: string[];
}

/** Statistiques de la page « Mon compte ». Les taux valent null tant qu'il n'y a rien à mesurer. */
export interface AccountStats {
  gamesPlayed: number;
  gamesWon: number;
  winRate: number | null;
  podiums: number;
  bestScore: number | null;
  totalScore: number;
  averageRank: number | null;
  currentWinStreak: number;
  bestWinStreak: number;
  correctGuesses: number;
  guessOpportunities: number;
  /** Taux de bonne réponse sur les morceaux des autres. */
  accuracy: number | null;
  /** Part des votes des autres qui ne t'ont pas démasqué sur tes morceaux. */
  camouflageRate: number | null;
  songsBrought: number;
  distinctSongs: number;
  distinctArtists: number;
  biggestGame: number | null;
  hostedGames: number;
  awards: Record<StatKey, number>;
  topArtists: TopArtist[];
  /** Nombre de parties par place finale : index 0 = 1re place, … dernier index = 5e et au-delà. */
  rankHistogram: number[];
  topSongs: SongCount[];
  /** Ton morceau le mieux caché (le moins souvent trouvé, à nombre de votants égal le plus disputé). */
  bestHiddenSong: HiddenSong | null;
  firstPlayedAt: string | null;
  lastPlayedAt: string | null;
  recentGames: RecentGame[];
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
const TOP_ARTISTS = 5;
const TOP_SONGS = 8;
const ARTIST_COVERS = 4;
const RANK_BUCKETS = 5;
const RECENT = 10;

export function computeAccountStats(records: readonly PlayerGameRecord[]): AccountStats {
  const games = [...records].sort((a, b) => a.finishedAt.getTime() - b.finishedAt.getTime());
  const won = (g: PlayerGameRecord) => g.rank === 1;
  const sum = (f: (g: PlayerGameRecord) => number) => games.reduce((n, g) => n + f(g), 0);

  let streak = 0;
  let bestStreak = 0;
  for (const g of games) {
    streak = won(g) ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }

  const awards: Record<StatKey, number> = { detective: 0, camouflage: 0, ear: 0, popular: 0, collector: 0 };
  for (const g of games) for (const a of g.awards) if (a in awards) awards[a]++;

  const songs = games.flatMap((g) => g.songs);
  const artistCount = new Map<string, RankedCount & { covers: Map<string, number> }>();
  const songCount = new Map<string, SongCount>();
  for (const s of songs) {
    const key = s.artistName.trim().toLowerCase();
    const a = artistCount.get(key) ?? { name: s.artistName, count: 0, covers: new Map<string, number>() };
    a.count++;
    if (s.artworkUrl) a.covers.set(s.artworkUrl, (a.covers.get(s.artworkUrl) ?? 0) + 1);
    artistCount.set(key, a);
    const t = songCount.get(s.catalogId) ?? { catalogId: s.catalogId, title: s.title, artistName: s.artistName, artworkUrl: s.artworkUrl, count: 0 };
    t.count++;
    songCount.set(s.catalogId, t);
  }
  // Ordre stable : le plus fréquent, puis ordre alphabétique.
  const byCount = <T extends { count: number }>(name: (x: T) => string) => (a: T, b: T) =>
    b.count - a.count || name(a).localeCompare(name(b), 'fr');

  let hidden: HiddenSong | null = null;
  for (const s of songs) {
    if (s.skipped || s.voterCount === 0) continue;
    const r = s.foundCount / s.voterCount;
    const best = hidden ? hidden.foundCount / hidden.voterCount : Infinity;
    if (!hidden || r < best || (r === best && s.voterCount > hidden.voterCount)) {
      hidden = { title: s.title, artistName: s.artistName, artworkUrl: s.artworkUrl, foundCount: s.foundCount, voterCount: s.voterCount };
    }
  }

  const correct = sum((g) => g.correctGuesses);
  const opportunities = sum((g) => g.guessOpportunities);
  const found = sum((g) => g.timesFound);
  const possible = sum((g) => g.timesFoundPossible);
  const gamesWon = games.filter(won).length;

  return {
    gamesPlayed: games.length,
    gamesWon,
    winRate: ratio(gamesWon, games.length),
    podiums: games.filter((g) => g.rank <= 3).length,
    bestScore: games.length ? Math.max(...games.map((g) => g.score)) : null,
    totalScore: sum((g) => g.score),
    averageRank: ratio(sum((g) => g.rank), games.length),
    currentWinStreak: streak,
    bestWinStreak: bestStreak,
    correctGuesses: correct,
    guessOpportunities: opportunities,
    accuracy: ratio(correct, opportunities),
    camouflageRate: possible > 0 ? 1 - found / possible : null,
    songsBrought: songs.length,
    distinctSongs: songCount.size,
    distinctArtists: artistCount.size,
    biggestGame: games.length ? Math.max(...games.map((g) => g.playerCount)) : null,
    hostedGames: games.filter((g) => g.wasHost).length,
    awards,
    topArtists: [...artistCount.values()]
      .sort(byCount((x) => x.name))
      .slice(0, TOP_ARTISTS)
      .map(({ name, count, covers }) => ({
        name,
        count,
        artworkUrls: [...covers.entries()]
          .sort((x, y) => y[1] - x[1])
          .slice(0, ARTIST_COVERS)
          .map(([url]) => url),
        imageUrl: null,
      })),
    rankHistogram: Array.from({ length: RANK_BUCKETS }, (_, i) =>
      games.filter((g) => (i === RANK_BUCKETS - 1 ? g.rank >= RANK_BUCKETS : g.rank === i + 1)).length,
    ),
    topSongs: [...songCount.values()].sort(byCount((x) => x.title)).slice(0, TOP_SONGS),
    bestHiddenSong: hidden,
    firstPlayedAt: games[0]?.finishedAt.toISOString() ?? null,
    lastPlayedAt: games.at(-1)?.finishedAt.toISOString() ?? null,
    recentGames: games
      .slice(-RECENT)
      .reverse()
      .map((g) => ({
        finishedAt: g.finishedAt.toISOString(),
        playerCount: g.playerCount,
        rank: g.rank,
        score: g.score,
        won: won(g),
        correctGuesses: g.correctGuesses,
        guessOpportunities: g.guessOpportunities,
        mode: g.mode,
        artworkUrls: [...new Set(g.songs.map((x) => x.artworkUrl).filter((u): u is string => !!u))],
      })),
  };
}
