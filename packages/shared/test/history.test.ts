import { describe, expect, it } from 'vitest';
import { computeAccountStats, computePlayerGameFacts, type HistoryRoundInput, type PlayerGameRecord } from '../src/index.js';

const song = (id: string, artist = 'Artiste') => ({ catalogId: id, title: `Titre ${id}`, artistName: artist, artworkUrl: null });
const round = (ownerId: string, votes: Record<string, string>, skipped = false, s = song(ownerId)): HistoryRoundInput => ({
  ownerId,
  skipped,
  confirmedVotes: new Map(Object.entries(votes)),
  song: s,
});

describe('faits de jeu d’un joueur', () => {
  const ids = ['a', 'b', 'c'];
  const rounds = [
    round('a', { b: 'a', c: 'b' }), // a démasqué 1 fois sur 2
    round('b', { a: 'b', c: 'a' }), // a trouve
    round('c', { a: 'b', b: 'c' }), // a se trompe
    round('c', { a: 'c', b: 'c' }, true), // passée : ignorée
  ];

  it('bonnes réponses, possibilités, démasquage, morceaux', () => {
    const f = computePlayerGameFacts('a', ids, rounds);
    expect(f).toMatchObject({ roundsPlayed: 3, correctGuesses: 1, guessOpportunities: 2, timesFound: 1, timesFoundPossible: 2 });
    expect(f.songs).toEqual([{ ...song('a'), skipped: false, foundCount: 1, voterCount: 2 }]);
  });

  it('morceau passé : compté comme apporté, sans votants', () => {
    const f = computePlayerGameFacts('c', ids, rounds);
    expect(f.songs.map((s) => [s.skipped, s.voterCount])).toEqual([
      [false, 2],
      [true, 0],
    ]);
    expect(f.guessOpportunities).toBe(2);
  });

  it('non-vote = mauvaise réponse (mais compte dans les possibilités)', () => {
    const f = computePlayerGameFacts('b', ids, [round('a', {})]);
    expect(f).toMatchObject({ correctGuesses: 0, guessOpportunities: 1 });
  });
});

const rec = (over: Partial<PlayerGameRecord>): PlayerGameRecord => ({
  finishedAt: new Date('2026-12-01T20:00:00Z'),
  mode: 'BASIC',
  malicious: false,
  wasHost: false,
  playerCount: 4,
  roundsPlayed: 4,
  score: 3,
  rank: 2,
  correctGuesses: 2,
  guessOpportunities: 3,
  timesFound: 1,
  timesFoundPossible: 3,
  awards: [],
  songs: [],
  ...over,
});

describe('statistiques du compte', () => {
  it('aucune partie : compteurs à zéro, taux non définis', () => {
    const s = computeAccountStats([]);
    expect(s).toMatchObject({ gamesPlayed: 0, winRate: null, accuracy: null, camouflageRate: null, bestScore: null, firstPlayedAt: null });
  });

  it('victoires, séries (dans l’ordre chronologique), podiums, taux', () => {
    const d = (day: number) => new Date(Date.UTC(2026, 11, day));
    const s = computeAccountStats([
      rec({ finishedAt: d(5), rank: 1, score: 9 }),
      rec({ finishedAt: d(1), rank: 1 }),
      rec({ finishedAt: d(2), rank: 1, wasHost: true }),
      rec({ finishedAt: d(3), rank: 4 }),
      rec({ finishedAt: d(4), rank: 1, awards: ['detective', 'ear'] }),
    ]);
    expect(s).toMatchObject({
      gamesPlayed: 5,
      gamesWon: 4,
      winRate: 0.8,
      podiums: 4,
      bestScore: 9,
      currentWinStreak: 2,
      bestWinStreak: 2,
      hostedGames: 1,
      correctGuesses: 10,
      guessOpportunities: 15,
      accuracy: 10 / 15,
      camouflageRate: 1 - 5 / 15,
      averageRank: 8 / 5,
    });
    expect(s.awards).toMatchObject({ detective: 1, ear: 1, camouflage: 0 });
    expect(s.firstPlayedAt).toBe(d(1).toISOString());
    expect(s.recentGames.map((g) => g.finishedAt)).toEqual([5, 4, 3, 2, 1].map((n) => d(n).toISOString()));
  });

  it('égalité au rang 1 = victoire', () => {
    expect(computeAccountStats([rec({ rank: 1 }), rec({ rank: 1 })]).gamesWon).toBe(2);
  });

  it('goûts : morceaux différents, artistes favoris (insensibles à la casse), meilleure planque', () => {
    const s1 = { ...song('x', 'Daft Punk'), skipped: false, foundCount: 3, voterCount: 3 };
    const s2 = { ...song('y', 'daft punk'), skipped: false, foundCount: 0, voterCount: 2 };
    const s3 = { ...song('z', 'Stromae'), skipped: false, foundCount: 0, voterCount: 5 };
    const s4 = { ...song('w', 'Queen'), skipped: true, foundCount: 0, voterCount: 0 };
    const s = computeAccountStats([rec({ songs: [s1, s2] }), rec({ songs: [s1, s3, s4] })]);
    expect(s.songsBrought).toBe(5);
    expect(s.distinctSongs).toBe(4);
    expect(s.distinctArtists).toBe(3);
    expect(s.topArtists[0]).toEqual({ name: 'Daft Punk', count: 3, artworkUrls: [], imageUrl: null });
    expect(s.topSongs[0]).toMatchObject({ catalogId: 'x', count: 2 });
    // Jamais trouvé, et le plus de votants : Stromae (5) plutôt que y (2) ; le morceau passé est ignoré.
    expect(s.bestHiddenSong).toMatchObject({ title: 'Titre z', foundCount: 0, voterCount: 5 });
  });

  it('pochettes : par artiste (les plus fréquentes d’abord), par partie', () => {
    const art = (id: string, artist: string, url: string) => ({
      ...song(id, artist),
      artworkUrl: url,
      skipped: false,
      foundCount: 0,
      voterCount: 2,
    });
    const s = computeAccountStats([
      rec({ finishedAt: new Date(Date.UTC(2026, 0, 2)), songs: [art('a', 'Queen', 'u1'), art('b', 'Queen', 'u2')] }),
      rec({ finishedAt: new Date(Date.UTC(2026, 0, 1)), songs: [art('b', 'Queen', 'u2'), { ...song('c', 'Queen'), skipped: false, foundCount: 0, voterCount: 2 }] }),
    ]);
    expect(s.topArtists[0]!.artworkUrls).toEqual(['u2', 'u1']);
    expect(s.recentGames.map((g) => g.artworkUrls)).toEqual([['u1', 'u2'], ['u2']]);
  });

  it('répartition des places : 1re à 4e, puis 5e et au-delà', () => {
    const ranks = [1, 1, 2, 3, 5, 7, 4];
    const s = computeAccountStats(ranks.map((rank, i) => rec({ rank, finishedAt: new Date(Date.UTC(2026, 0, i + 1)) })));
    expect(s.rankHistogram).toEqual([2, 1, 1, 1, 2]);
    expect(computeAccountStats([]).rankHistogram).toEqual([0, 0, 0, 0, 0]);
  });

  it('les 10 dernières parties seulement', () => {
    const many = Array.from({ length: 14 }, (_, i) => rec({ finishedAt: new Date(Date.UTC(2026, 0, i + 1)) }));
    expect(computeAccountStats(many).recentGames).toHaveLength(10);
  });
});
