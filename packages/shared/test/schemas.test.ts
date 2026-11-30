import { describe, expect, it } from 'vitest';
import { createRoomBodySchema, nicknameKey, nicknameSchema, reconnectBodySchema } from '../src/index.js';

describe('pseudo', () => {
  it('nettoie les espaces et caractères de contrôle', () => {
    expect(nicknameSchema.parse('  Tim \u0000 le\tMDJ  ')).toBe('Tim le MDJ');
  });

  it('refuse un pseudo vide ou trop long', () => {
    expect(nicknameSchema.safeParse('   ').success).toBe(false);
    expect(nicknameSchema.safeParse('a'.repeat(21)).success).toBe(false);
    expect(nicknameSchema.safeParse('a'.repeat(20)).success).toBe(true);
  });

  it('compare sans tenir compte de la casse', () => {
    expect(nicknameKey('Élodie')).toBe(nicknameKey('élodie'));
  });

  it('refuse les champs inattendus', () => {
    expect(createRoomBodySchema.safeParse({ nickname: 'Tim', isHost: true }).success).toBe(false);
  });
});

describe('reconnexion', () => {
  it('exige un uuid et un jeton bien formé', () => {
    const playerId = '6f1c1d2e-8a0b-4c3d-9e4f-1a2b3c4d5e6f';
    expect(reconnectBodySchema.safeParse({ playerId, token: 'x'.repeat(43) }).success).toBe(true);
    expect(reconnectBodySchema.safeParse({ playerId, token: 'court' }).success).toBe(false);
    expect(reconnectBodySchema.safeParse({ playerId: 'pas-un-uuid', token: 'x'.repeat(43) }).success).toBe(false);
  });
});
