import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  NAME_EFFECTS,
  TITLES,
  achievementValues,
  earnedAchievementKeys,
  equipCosmeticsBodySchema,
  findNameEffect,
  findTitle,
  priceOf,
  rewardOf,
  unlockedCosmetics,
  type PlayerGameRecord,
  type PlayerSongRecord,
} from '../src/index.js';

let day = 0;
const game = (over: Partial<PlayerGameRecord> = {}): PlayerGameRecord => ({
  finishedAt: new Date(Date.UTC(2026, 11, 1) + day++ * 86_400_000),
  mode: 'BASIC',
  malicious: false,
  wasHost: false,
  playerCount: 4,
  roundsPlayed: 4,
  score: 10,
  rank: 2,
  correctGuesses: 1,
  guessOpportunities: 3,
  timesFound: 1,
  timesFoundPossible: 3,
  awards: [],
  songs: [],
  ...over,
});
const song = (over: Partial<PlayerSongRecord> = {}): PlayerSongRecord => ({
  catalogId: 'x',
  title: 'T',
  artistName: 'A',
  artworkUrl: null,
  skipped: false,
  foundCount: 1,
  voterCount: 3,
  ...over,
});
const times = (n: number, f: () => PlayerGameRecord) => Array.from({ length: n }, f);

describe('catalogue des succès et cosmétiques', () => {
  it('clés uniques, chaque succès récompense un cosmétique existant, chaque cosmétique a un succès', () => {
    const keys = ACHIEVEMENTS.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const a of ACHIEVEMENTS) expect(rewardOf(a), a.key).not.toBeNull();
    const rewarded = new Set(ACHIEVEMENTS.map((a) => `${a.reward.kind}:${a.reward.key}`));
    expect(rewarded.size).toBe(ACHIEVEMENTS.length); // un cosmétique = un succès
    // Chaque titre et effet vient d'un succès, ou s'achète en boutique.
    for (const t of TITLES) expect(rewarded.has(`title:${t.key}`) || priceOf(t) !== null || !!t.hidden || !!t.vip, t.key).toBe(true);
    for (const e of NAME_EFFECTS) expect(rewarded.has(`nameEffect:${e.key}`) || priceOf(e) !== null || !!e.hidden || !!e.vip, e.key).toBe(true);
    // Clés stockées en varchar(40).
    for (const k of [...keys, ...TITLES.map((t) => t.key), ...NAME_EFFECTS.map((e) => e.key)]) expect(k.length).toBeLessThanOrEqual(40);
  });

  it('recherche tolérante : clé inconnue ou vide → null', () => {
    expect(findTitle('rookie')?.label).toBe('Nouveau venu');
    expect(findTitle('gold')).toBeNull(); // effet, pas titre
    expect(findNameEffect('gold')?.kind).toBe('nameEffect');
    expect(findNameEffect(null)).toBeNull();
    expect(findTitle('')).toBeNull();
  });

  it('corps de la garde-robe : strict, null pour retirer', () => {
    expect(equipCosmeticsBodySchema.safeParse({ title: 'rookie', nameEffect: null }).success).toBe(true);
    // Champ absent : inchangé (boutique, demande de Tim du 01/12/2026).
    expect(equipCosmeticsBodySchema.safeParse({ title: null }).success).toBe(true);
    expect(equipCosmeticsBodySchema.safeParse({ banner: 'x'.repeat(41) }).success).toBe(false);
    expect(equipCosmeticsBodySchema.safeParse({ title: null, nameEffect: null, x: 1 }).success).toBe(false);
  });
});

describe('déblocage des succès à partir de l’historique', () => {
  it('aucune partie : rien', () => {
    expect(earnedAchievementKeys([])).toEqual([]);
  });

  it('première partie, première victoire', () => {
    expect(earnedAchievementKeys([game()])).toEqual(['first_game']);
    expect(earnedAchievementKeys([game({ rank: 1 })])).toEqual(expect.arrayContaining(['first_game', 'first_win']));
  });

  it('victoire ex aequo (rang 1 partagé) compte comme victoire', () => {
    expect(achievementValues([game({ rank: 1 }), game({ rank: 1 })]).first_win).toBe(2);
  });

  it('paliers de parties : 9 → pas « Habitué », 10 → oui', () => {
    expect(earnedAchievementKeys(times(9, () => game()))).not.toContain('games_10');
    expect(earnedAchievementKeys(times(10, () => game()))).toContain('games_10');
  });

  it('séries : la meilleure série compte, même interrompue depuis', () => {
    const records = [game({ rank: 1 }), game({ rank: 1 }), game({ rank: 1 }), game({ rank: 3 })];
    const keys = earnedAchievementKeys(records);
    expect(keys).toContain('streak_3');
    expect(keys).not.toContain('streak_5');
    // Série interrompue avant 3.
    expect(earnedAchievementKeys([game({ rank: 1 }), game({ rank: 1 }), game({ rank: 2 }), game({ rank: 1 })])).not.toContain('streak_3');
  });

  it('titres de fin de partie : 3 fois le même, et grand chelem avec les 5', () => {
    const keys = earnedAchievementKeys(times(3, () => game({ awards: ['detective'] })));
    expect(keys).toContain('award_detective');
    expect(keys).not.toContain('grand_slam');
    const all = earnedAchievementKeys([game({ awards: ['detective', 'camouflage', 'ear', 'popular', 'collector'] })]);
    expect(all).toContain('grand_slam');
    expect(all).not.toContain('award_ear'); // 1 fois seulement
    expect(achievementValues([game({ awards: ['ear', 'ear' as never] })]).grand_slam).toBe(1);
  });

  it('sans-faute : toutes les bonnes réponses avec au moins 5 votes', () => {
    expect(earnedAchievementKeys([game({ correctGuesses: 4, guessOpportunities: 4 })])).not.toContain('flawless');
    expect(earnedAchievementKeys([game({ correctGuesses: 5, guessOpportunities: 5 })])).toContain('flawless');
    expect(earnedAchievementKeys([game({ correctGuesses: 5, guessOpportunities: 6 })])).not.toContain('flawless');
  });

  it('fantôme : morceau jamais trouvé avec 3 votants ou plus, manche jouée', () => {
    expect(earnedAchievementKeys([game({ songs: [song({ foundCount: 0, voterCount: 3 })] })])).toContain('ghost_song');
    expect(earnedAchievementKeys([game({ songs: [song({ foundCount: 0, voterCount: 2 })] })])).not.toContain('ghost_song');
    expect(earnedAchievementKeys([game({ songs: [song({ foundCount: 0, voterCount: 0, skipped: true })] })])).not.toContain('ghost_song');
  });

  it('coup de maître : victoire en Malicieux uniquement', () => {
    expect(earnedAchievementKeys([game({ malicious: true, rank: 2 })])).not.toContain('malicious_win');
    expect(earnedAchievementKeys([game({ malicious: true, rank: 1 })])).toContain('malicious_win');
  });

  it('grande tablée, MDJ, éclectique, mélomane', () => {
    expect(earnedAchievementKeys([game({ playerCount: 8 })])).toContain('big_party');
    expect(earnedAchievementKeys([game({ playerCount: 7 })])).not.toContain('big_party');
    expect(earnedAchievementKeys(times(5, () => game({ wasHost: true })))).toContain('host_5');
    const artists = Array.from({ length: 25 }, (_, i) => song({ catalogId: `s${i}`, artistName: `Artiste ${i}` }));
    expect(earnedAchievementKeys([game({ songs: artists })])).toContain('artists_25');
    expect(earnedAchievementKeys([game({ songs: artists.slice(0, 24) })])).not.toContain('artists_25');
    expect(achievementValues([game({ songs: artists }), game({ songs: artists })]).songs_100).toBe(50);
  });

  it('cosmétiques débloqués : séparés par type, clés inconnues ignorées', () => {
    expect(unlockedCosmetics(['first_game', 'first_win', 'inconnu'])).toEqual({ titles: ['rookie'], nameEffects: ['gold'] });
  });
});
