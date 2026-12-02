import { describe, expect, it } from 'vitest';
import {
  artistVariants,
  collectionReward,
  matchGuess,
  podiumReward,
  rankOnline,
  raritiesByPopularity,
  artistBonusGold,
  matchTitle,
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
