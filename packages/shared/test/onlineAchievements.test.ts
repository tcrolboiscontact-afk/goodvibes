import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  CARD_RARITIES,
  NO_ONLINE_STATS,
  ONLINE_RULES,
  achievementValues,
  computeOnlineStats,
  earnedAchievementKeys,
  rewardOf,
  type OnlineStatsInput,
} from '../src/index.js';

const input = (over: Partial<OnlineStatsInput> = {}): OnlineStatsInput => ({
  games: [],
  cards: [],
  collectionsCompleted: 0,
  artistsFound: 0,
  ...over,
});

describe('succès du mode en ligne (02/12/2026)', () => {
  it('chaque succès en ligne a une valeur calculée et une récompense existante', () => {
    const values = achievementValues([], NO_ONLINE_STATS);
    for (const a of ACHIEVEMENTS.filter((x) => x.mode === 'online')) {
      expect(values[a.key], a.key).toBe(0);
      expect(rewardOf(a), a.key).not.toBeNull();
    }
    expect(ACHIEVEMENTS.filter((x) => x.mode === 'online').length).toBeGreaterThanOrEqual(20);
  });

  it('victoires, podiums et séries ne comptent que les parties à 2 joueurs ou plus', () => {
    const s = computeOnlineStats(
      input({
        games: [
          { rank: 1, correct: 3, players: 1 }, // solo : ni victoire ni série
          { rank: 1, correct: 5, players: 3 },
          { rank: 1, correct: 4, players: 2 },
          { rank: 2, correct: 2, players: 4 }, // casse la série
          { rank: 1, correct: 6, players: 2 },
          { rank: null, correct: 1, players: 3 }, // partie quittée : casse aussi
          { rank: 3, correct: 0, players: 3 }, // podium sans bonne réponse : pas de podium
        ],
      }),
    );
    expect(s).toMatchObject({ games: 7, wins: 3, bestWinStreak: 2, podiums: 4 });
  });

  it('partie parfaite : tous les titres trouvés, même en solo', () => {
    const s = computeOnlineStats(input({ games: [{ rank: 1, correct: ONLINE_RULES.rounds, players: 1 }] }));
    expect(s.perfectGames).toBe(1);
    expect(earnedAchievementKeys([], s)).toEqual(expect.arrayContaining(['online_first', 'online_perfect']));
    expect(earnedAchievementKeys([], s)).not.toContain('online_win');
  });

  it('cartes : par rareté, doublons, exemplaires max, nuancier complet', () => {
    const cards = CARD_RARITIES.map((rarity, i) => ({ rarity, distinct: 2, copies: 2 + i, maxCopies: 1 + i }));
    const s = computeOnlineStats(input({ cards: [...cards, { rarity: 'inconnue', distinct: 1, copies: 1, maxCopies: 1 }] }));
    expect(s.distinctCards).toBe(13);
    expect(s.cardsByRarity.faceb).toBe(3);
    expect(s.duplicates).toBe(0 + 1 + 2 + 3 + 4 + 5);
    expect(s.maxCopies).toBe(6);
    const v = achievementValues([], s);
    expect(v.all_rarities).toBe(CARD_RARITIES.length);
    expect(v.card_tube).toBe(6); // Tube, Classique et Légende
    expect(v.card_legende).toBe(2);
    expect(earnedAchievementKeys([], s)).toEqual(expect.arrayContaining(['cards_10', 'card_tube', 'card_legende', 'all_rarities', 'copies_5']));
  });

  it('collections et artistes reconnus viennent du journal des gains', () => {
    const s = computeOnlineStats(input({ collectionsCompleted: 10, artistsFound: 50 }));
    expect(earnedAchievementKeys([], s)).toEqual(expect.arrayContaining(['collection_1', 'collections_10', 'artists_50']));
    expect(earnedAchievementKeys([], s)).not.toContain('artists_300');
  });

  it('les parties entre amis ne débloquent aucun succès en ligne', () => {
    const online = new Set(ACHIEVEMENTS.filter((x) => x.mode === 'online').map((x) => x.key));
    expect(earnedAchievementKeys([]).filter((k) => online.has(k))).toEqual([]);
  });
});
