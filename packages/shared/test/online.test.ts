import { describe, expect, it } from 'vitest';
import {
  artistVariants,
  collectionReward,
  matchGuess,
  podiumReward,
  rankOnline,
  raritiesByPopularity,
  raritiesByUniverse,
  artistBonusGold,
  matchTitle,
  simplifyTitle,
  computeStreak,
  workNames,
  matchWork,
  streakBonusPct,
  boostedWeights,
} from '../src/index.js';

describe('réponses du blindtest en ligne', () => {
  const track = { title: 'Bohemian Rhapsody (Remastered 2011)', artist: 'Queen' };

  it('accepte le titre simplifié, sans casse ni accents', () => {
    expect(matchGuess('bohemian rhapsody', track)).toBe('title');
    expect(matchGuess('BOHEMIAN RHAPSODY', track)).toBe('title');
    expect(matchGuess('Bohemian Rhapsody (Remastered 2011)', track)).toBe('title');
  });

  it("accepte l'artiste seul", () => {
    expect(matchGuess('queen', track)).toBe('artist');
  });

  it('tolère les fautes légères', () => {
    expect(matchGuess('bohemian rapsody', track)).toBe('title');
    expect(matchGuess('bohemien rapsody', track)).toBe('title');
    expect(matchGuess('quen', track)).toBe('artist');
  });

  it('refuse une réponse trop éloignée ou trop courte', () => {
    expect(matchGuess('bohemian', track)).toBeNull();
    expect(matchGuess('q', track)).toBeNull();
    expect(matchGuess('king', track)).toBeNull();
  });

  it('ignore « feat. », les crochets et les mentions de version', () => {
    expect(simplifyTitle('Get Lucky (feat. Pharrell Williams)')).toBe('get lucky');
    expect(simplifyTitle('Blinding Lights - Radio Edit')).toBe('blinding lights');
    expect(simplifyTitle('Levitating feat. DaBaby')).toBe('levitating');
    expect(simplifyTitle('Ça (Live) [Remix]')).toBe('ca');
  });

  it('accepte chacun des artistes crédités', () => {
    const t = { title: 'Get Lucky', artist: 'Daft Punk feat. Pharrell Williams & Nile Rodgers' };
    expect(matchGuess('daft punk', t)).toBe('artist');
    expect(matchGuess('pharrell williams', t)).toBe('artist');
    expect(matchGuess('nile rodgers', t)).toBe('artist');
    expect(artistVariants('The Weeknd')).toContain('weeknd');
  });

  it('gère les accents et apostrophes', () => {
    const t = { title: "L'enfer", artist: 'Stromae' };
    expect(matchGuess('lenfer', t)).toBe('title');
    expect(matchGuess("l'enfer", t)).toBe('title');
    expect(matchGuess('Angèle', { title: 'Libre', artist: 'Angèle' })).toBe('artist');
    expect(matchGuess('angele', { title: 'Libre', artist: 'Angèle' })).toBe('artist');
  });
});

describe('raretés', () => {
  it('se répartissent selon la popularité dans le catalogue', () => {
    const ranks = new Map<string, number | null>();
    for (let i = 0; i < 1000; i++) ranks.set(`t${i}`, 300_000 + i * 600);
    ranks.set('inconnu', null);
    ranks.set('introuvable', -1);
    const r = raritiesByPopularity(ranks);
    const count = (k: string) => [...r.values()].filter((v) => v === k).length;
    expect(count('legende')).toBe(30);
    expect(count('classique')).toBe(60);
    expect(count('tube')).toBe(110);
    expect(count('hit')).toBe(180);
    expect(count('single')).toBe(271);
    expect(r.get('t999')).toBe('legende');
    expect(r.get('t0')).toBe('faceb');
    expect(r.get('inconnu')).toBe('faceb');
    expect(r.get('introuvable')).toBe('faceb');
  });

  it('rareté par univers : une BO peu écoutée mais la plus populaire de son univers devient Légende', () => {
    const entries = new Map<string, { rank: number | null; universe: string | null }>();
    // Catalogue général très écouté, films bien moins écoutés.
    for (let i = 0; i < 100; i++) entries.set(`pop${i}`, { rank: 800_000 + i * 1000, universe: null });
    for (let i = 0; i < 100; i++) entries.set(`film${i}`, { rank: 100_000 + i * 100, universe: 'films' });
    const r = raritiesByUniverse(entries);
    expect(r.get('film99')).toBe('legende');
    expect(r.get('pop99')).toBe('legende');
    const count = (prefix: string, k: string) => [...r].filter(([id, v]) => id.startsWith(prefix) && v === k).length;
    expect(count('film', 'legende')).toBe(3);
    expect(count('pop', 'legende')).toBe(3);
    // Sans univers à part, la meilleure BO ne serait qu’un Single.
    const flat = raritiesByPopularity(new Map([...entries].map(([id, e]) => [id, e.rank])));
    expect(flat.get('film99')).toBe('single');
  });

  it('des rangs Deezer tous très hauts ne donnent pas que des Face B (ni que des Légende)', () => {
    const ranks = new Map<string, number | null>();
    for (let i = 0; i < 200; i++) ranks.set(`t${i}`, 900_000 + i);
    const r = raritiesByPopularity(ranks);
    expect(new Set(r.values()).size).toBe(6);
  });

  it('bonus artiste : 2 à 15 Disques selon la notoriété', () => {
    expect(artistBonusGold(30_000_000)).toBe(2);
    expect(artistBonusGold(5_000)).toBe(15);
    expect(artistBonusGold(500_000)).toBeGreaterThan(2);
    expect(artistBonusGold(500_000)).toBeLessThan(15);
    expect(artistBonusGold(null)).toBe(6);
  });

  it('seul le titre débloque', () => {
    expect(matchTitle('alors on danse', 'Alors on danse')).toBe(true);
    expect(matchTitle('stromae', 'Alors on danse')).toBe(false);
  });
});

describe('classement en ligne', () => {
  it('trie par bonnes réponses puis rapidité, égalités à la même place', () => {
    const r = rankOnline([
      { userId: 'a', correct: 3, totalMs: 20_000 },
      { userId: 'b', correct: 5, totalMs: 90_000 },
      { userId: 'c', correct: 3, totalMs: 10_000 },
      { userId: 'd', correct: 3, totalMs: 10_000 },
    ]);
    expect(r.map((x) => [x.userId, x.rank])).toEqual([
      ['b', 1],
      ['c', 2],
      ['d', 2],
      ['a', 4],
    ]);
  });

  it('podium : diamant au 1er seulement, rien en solo ni sans bonne réponse', () => {
    expect(podiumReward(1, 4, true)).toEqual({ gold: 40, diamond: 1 });
    expect(podiumReward(2, 4, true)?.diamond).toBe(0);
    expect(podiumReward(4, 4, true)).toBeNull();
    expect(podiumReward(1, 8, false)).toBeNull();
    expect(podiumReward(1, 0, true)).toBeNull();
  });

  it('récompense de collection croissante avec la taille', () => {
    expect(collectionReward(4).gold).toBeLessThan(collectionReward(12).gold);
  });
});

describe('série de jours en ligne', () => {
  // 12:00 à Paris le 10/12/2026 = 11:00 UTC.
  const day = (d: number, h = 11) => new Date(Date.UTC(2026, 11, d, h));
  it('barème : +5 % par jour à partir du 2e, plafond +30 %', () => {
    expect([0, 1, 2, 3, 7, 8, 30].map(streakBonusPct)).toEqual([0, 0, 5, 10, 30, 30, 30]);
  });
  it('compte les jours d’affilée, aujourd’hui compris', () => {
    expect(computeStreak([day(8), day(9), day(10)], day(10, 15))).toEqual({ days: 3, playedToday: true, bonusPct: 10 });
  });
  it('pas encore joué aujourd’hui : la série d’hier compte et la prochaine partie la prolonge', () => {
    expect(computeStreak([day(8), day(9)], day(10))).toEqual({ days: 2, playedToday: false, bonusPct: 10 });
  });
  it('un jour manqué remet la série à zéro', () => {
    expect(computeStreak([day(6), day(7), day(8)], day(10))).toEqual({ days: 0, playedToday: false, bonusPct: 0 });
    expect(computeStreak([], day(10))).toEqual({ days: 0, playedToday: false, bonusPct: 0 });
  });
  it('plusieurs parties le même jour ne comptent qu’un jour', () => {
    expect(computeStreak([day(9, 8), day(9, 20), day(10, 9)], day(10, 12)).days).toBe(2);
  });
  it('jour calendaire de Paris (minuit à Paris, pas UTC)', () => {
    // 23:30 UTC le 9 = 00:30 à Paris le 10.
    const lateNight = new Date(Date.UTC(2026, 11, 9, 23, 30));
    expect(computeStreak([day(9, 12), lateNight], day(10, 12))).toMatchObject({ days: 2, playedToday: true });
  });
  it('le bonus ne touche que Tube, Classique et Légende', () => {
    expect(boostedWeights({ faceb: 10, tube: 10, legende: 1 }, 30)).toEqual({ faceb: 1000, tube: 1300, legende: 130 });
  });
});

describe('nom de l’œuvre (jeux vidéo, films, séries)', () => {
  const zelda = workNames('The Legend of Zelda: Breath of the Wild (Original Soundtrack)', ['Zelda']);
  const potter = workNames('Harry Potter and the Chamber of Secrets (Original Motion Picture Soundtrack)');
  const got = workNames('Game of Thrones: Season 8 (Music from the HBO Series)');
  it('nettoie les mentions de bande originale', () => {
    expect(zelda).toEqual(expect.arrayContaining(['the legend of zelda breath of the wild', 'breath of the wild', 'zelda']));
    expect(potter).toContain('harry potter and the chamber of secrets');
    expect(workNames('Original Soundtrack')).toEqual([]);
  });
  it('accepte le nom exact, une partie significative ou une petite faute', () => {
    expect(matchWork('Zelda', zelda)).toBe(true);
    expect(matchWork('breath of the wild', zelda)).toBe(true);
    expect(matchWork('legend of zelda', zelda)).toBe(true);
    expect(matchWork('Harry Poter', ['harry potter'])).toBe(true);
    expect(matchWork('harry potter', potter)).toBe(true);
    expect(matchWork('game of thrones', got)).toBe(true);
  });
  it('refuse les mots vides ou trop courts', () => {
    expect(matchWork('the', zelda)).toBe(false);
    expect(matchWork('of the', zelda)).toBe(false);
    expect(matchWork('wild', zelda)).toBe(false);
    expect(matchWork('chamber', potter)).toBe(false);
    expect(matchWork('season', got)).toBe(false);
  });
});
