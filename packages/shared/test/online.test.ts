import { describe, expect, it } from 'vitest';
import {
  artistVariants,
  collectionReward,
  matchGuess,
  podiumReward,
  rankOnline,
  rarityFromDeezerRank,
  simplifyTitle,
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
  it('suivent le rang Deezer', () => {
    expect(rarityFromDeezerRank(null)).toBe('faceb');
    expect(rarityFromDeezerRank(100_000)).toBe('faceb');
    expect(rarityFromDeezerRank(500_000)).toBe('single');
    expect(rarityFromDeezerRank(700_000)).toBe('hit');
    expect(rarityFromDeezerRank(800_000)).toBe('tube');
    expect(rarityFromDeezerRank(900_000)).toBe('classique');
    expect(rarityFromDeezerRank(990_000)).toBe('legende');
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
