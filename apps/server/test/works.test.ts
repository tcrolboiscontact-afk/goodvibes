import { matchWork } from '@musicover/shared';
import { describe, expect, it } from 'vitest';
import { isWorkTrack, rarityUniverse, workNamesOf } from '../src/online/works.js';

const base = { title: 'Main Theme', artist: 'Nintendo Sound Team', genre: 'Soundtrack', themes: [] as string[] };

describe('nom de l’œuvre pour les bandes originales', () => {
  it('jeu vidéo : nom de l’album et licence reconnue', () => {
    const t = { ...base, themes: ['jeux-video'], album: 'The Legend of Zelda: Tears of the Kingdom (Original Soundtrack)' };
    expect(isWorkTrack(t)).toBe(true);
    const names = workNamesOf(t);
    expect(matchWork('zelda', names)).toBe(true);
    expect(matchWork('tears of the kingdom', names)).toBe(true);
  });
  it('film : le nom du film suffit', () => {
    const t = { ...base, title: 'Hedwig’s Theme', artist: 'John Williams', themes: ['films-series'], album: "Harry Potter and the Sorcerer's Stone (Original Motion Picture Soundtrack)" };
    expect(matchWork('Harry Potter', workNamesOf(t))).toBe(true);
  });
  it('chanson ordinaire : seul le titre compte (pas l’album)', () => {
    const t = { title: 'Bad Guy', artist: 'Billie Eilish', genre: 'Alternative', themes: [], album: 'When We All Fall Asleep, Where Do We Go?' };
    expect(isWorkTrack(t)).toBe(false);
    expect(workNamesOf(t)).toEqual([]);
  });
});

describe('univers de rareté', () => {
  it('jeux vidéo, films & séries, ou catalogue général', () => {
    expect(rarityUniverse({ themes: ['minecraft'], genre: null })).toBe('jeux-video');
    expect(rarityUniverse({ themes: ['anime'], genre: 'Pop' })).toBe('films');
    expect(rarityUniverse({ themes: [], genre: 'Soundtrack' })).toBe('films');
    expect(rarityUniverse({ themes: [], genre: 'Pop' })).toBeNull();
  });
});
