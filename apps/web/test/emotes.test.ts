import { describe, expect, it } from 'vitest';
import { laneOf, pushEmote, type DisplayedEmote, type DisplayLimits } from '../src/lib/emotes.js';

const limits: DisplayLimits = { max: 4, perPlayer: 2 };
let n = 0;
const item = (playerId: string): DisplayedEmote => ({ id: `e${++n}`, playerId, emote: 'fire', shownAt: n });

describe('file d’affichage des emotes', () => {
  it('garde au plus N emotes par joueur en retirant les plus anciennes', () => {
    const a1 = item('a');
    const a2 = item('a');
    const a3 = item('a');
    let list = pushEmote([], a1, limits);
    list = pushEmote(list, a2, limits);
    list = pushEmote(list, a3, limits);
    expect(list.map((e) => e.id)).toEqual([a2.id, a3.id]);
  });

  it('plafonne le total affiché, un joueur bavard ne masque pas les autres', () => {
    let list: DisplayedEmote[] = [];
    const b = item('b');
    list = pushEmote(list, b, limits);
    for (let i = 0; i < 10; i++) list = pushEmote(list, item('a'), limits);
    expect(list).toHaveLength(3);
    expect(list[0]).toBe(b);
    for (const p of ['c', 'd', 'e']) list = pushEmote(list, item(p), limits);
    expect(list).toHaveLength(4);
    expect(list.map((e) => e.playerId)).toEqual(['a', 'c', 'd', 'e']);
  });

  it('ignore un doublon (même identifiant reçu deux fois)', () => {
    const a = item('a');
    expect(pushEmote(pushEmote([], a, limits), a, limits)).toHaveLength(1);
  });

  it('répartit les emotes de façon stable entre 0 et 1', () => {
    const lanes = Array.from({ length: 50 }, (_, i) => laneOf(`id-${i}`));
    expect(lanes.every((l) => l >= 0 && l < 1)).toBe(true);
    expect(laneOf('abc')).toBe(laneOf('abc'));
    expect(new Set(lanes.map((l) => Math.floor(l * 4))).size).toBe(4);
  });
});
