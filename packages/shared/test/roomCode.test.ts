import { randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ROOM_CODE_ALPHABET,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  roomCodeSchema,
} from '../src/index.js';

describe('code de ROOM', () => {
  it('ne contient aucun caractère ambigu', () => {
    for (const c of ['0', 'O', '1', 'I']) expect(ROOM_CODE_ALPHABET).not.toContain(c);
  });

  it('génère 6 caractères valides', () => {
    for (let i = 0; i < 500; i++) {
      const code = generateRoomCode(randomInt);
      expect(code).toHaveLength(6);
      expect(isValidRoomCode(code)).toBe(true);
      expect(code).not.toMatch(/[01IO]/);
    }
  });

  it('utilise la source aléatoire injectée', () => {
    expect(generateRoomCode(() => 0)).toBe('AAAAAA');
    expect(generateRoomCode((max) => max - 1)).toBe('999999');
  });

  it('normalise la saisie', () => {
    expect(normalizeRoomCode(' ab-c d2 3 ')).toBe('ABCD23');
    expect(roomCodeSchema.parse('abcd23')).toBe('ABCD23');
  });

  it('refuse les codes invalides', () => {
    expect(isValidRoomCode('ABCD2')).toBe(false);
    expect(isValidRoomCode('ABCD230')).toBe(false);
    expect(isValidRoomCode('ABCDO2')).toBe(false);
    expect(roomCodeSchema.safeParse('ABC01I').success).toBe(false);
  });
});
