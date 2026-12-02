import { describe, expect, it } from 'vitest';
import {
  NICKNAME_BLOCKED_MESSAGE,
  NICKNAME_CHARSET_MESSAGE,
  NICKNAME_NEEDS_ALNUM_MESSAGE,
  containsBlockedTerm,
  generateFriendCode,
  isValidFriendCode,
  nicknameSchema,
  updateProfileBodySchema,
} from '../src/index.js';

function message(nickname: string): string | undefined {
  const r = nicknameSchema.safeParse(nickname);
  return r.success ? undefined : r.error.issues[0]?.message;
}

describe('pseudos interdits', () => {
  it.each([
    'connard', 'Salope', 'fils de pute', 'FDP', 'ntm', 'Le con', 'TimLeCon', 'pd', 'p.d',
    'fuck', 'motherfucker', 'bitch', 'nigger', 'sale arabe', 'SaleJuif', 'bougnoule',
    'nazi', 'Hitler', 'Adolf', 'Sieg Heil', 'heil', '1488', 'kkk', 'SS', 'gestapo', 'Auschwitz',
    'Daesh', 'Ben Laden', 'terroriste', 'jihadiste',
    'pedophile', 'pédo', 'violeur', 'viol', 'rapist', 'inceste', 'porno', 'xxx',
  ])('refuse « %s »', (nickname) => {
    expect(message(nickname)).toBe(NICKNAME_BLOCKED_MESSAGE);
  });

  it.each([
    ['leet speak', 'n4z1'],
    ['leet speak 2', 'c0nn4rd'],
    ['leet speak 3', '$al0pe'],
    ['leet speak 4', 'h1tl3r'],
    ['majuscules', 'NaZi'],
    ['accents', 'Nâzï'],
    ['lettres répétées', 'fuuuuuck'],
    ['lettres répétées 2', 'connnnard'],
    ['espaces', 'n a z i'],
    ['ponctuation', 'n.a.z.i'],
    ['tirets', 'f-u-c-k'],
    ['tirets bas', 'p_d'],
    ['collé à un autre mot', 'xXconnardXx'],
    ['collé à un autre mot 2', 'Timhitler'],
    ['cyrillique', 'nаzі'],
    ['pleine largeur', 'ｎａｚｉ'],
    ['lettres mathématiques', '𝐧𝐚𝐳𝐢'],
    ['séparateur invisible', 'na​zi'],
    ['chiffres autour', '88nazi88'],
    ['14/88', '14-88'],
  ])('déjoue les contournements (%s)', (_label, nickname) => {
    expect(containsBlockedTerm(nickname)).toBe(true);
    expect(message(nickname)).toBe(NICKNAME_BLOCKED_MESSAGE);
  });
});

describe('pas de faux positifs (problème de Scunthorpe)', () => {
  it.each([
    'Tim', 'Élodie', 'Connor', 'Conrad', 'Leçon', 'Scunthorpe', 'Nazim', 'Nazir', 'Adolfo',
    'Habite', 'Député', 'Unique', 'Analyse', 'Classe', 'Bassiste', 'Assia', 'Sussex', 'Essex',
    'Violette', 'Violon', 'Grape', 'Therapist', 'Mongolie', 'Nigaud', 'Niger', 'Nigel',
    'Cocktail', 'Peacock', 'Dickens', 'Hitchcock', 'Pedro', 'Torpedo', 'Japon', 'Pakistan',
    'Montenegro', 'Pornic', 'Sucette', 'Pussycat', 'Shiitake', 'Culture', 'Cumulus', 'Sasha',
    'Arsenal', 'Bitume', 'Constance', 'Concombre', 'Sexton', 'Middlesex', 'Raccoon',
    'Spice Girls', 'Kamikaze', 'Jihane', 'Talib', 'Siegfried', 'Reichert', 'Merahi', 'Isis',
    'Tim93', 'Léa 2008', 'Joueur 1', 'DJ Mix', 'Pédalo', 'Marie-Ève', "O'Neil", 'Jean_88',
    'Sarrasin', 'Bataclan', 'Kévin du 77', 'Nikola', 'Assassin', 'Mohamed', 'Zoé', 'Chloé ★',
    'Lucas 🎸', '李小龍', 'Владимир', 'محمد',
  ])('accepte « %s »', (nickname) => {
    expect(message(nickname)).toBeUndefined();
  });
});

describe('caractères et longueur', () => {
  it('limite à 20 caractères', () => {
    expect(message('a'.repeat(21))).toMatch(/20 caractères/);
  });

  it('exige au moins une lettre ou un chiffre', () => {
    expect(message('...')).toBe(NICKNAME_NEEDS_ALNUM_MESSAGE);
    expect(message('🎸🎸')).toBe(NICKNAME_NEEDS_ALNUM_MESSAGE);
  });

  it('refuse le texte « zalgo » et les symboles de dessin', () => {
    expect(message('T́̂̃im')).toBe(NICKNAME_CHARSET_MESSAGE);
    expect(message('Tim ▓▓▓')).toBe(NICKNAME_CHARSET_MESSAGE);
    expect(message('Tim ∑')).toBe(NICKNAME_CHARSET_MESSAGE);
  });

  it('accepte les accents normaux', () => {
    expect(message('Gaëlle')).toBeUndefined();
    expect(message('Ẹ́mile')).toBeUndefined();
  });
});

describe('autres validations inchangées', () => {
  it('la modification du pseudo de compte passe par le même filtre', () => {
    expect(updateProfileBodySchema.safeParse({ nickname: 'connard' }).success).toBe(false);
    expect(updateProfileBodySchema.safeParse({ nickname: 'Tim' }).success).toBe(true);
  });

  it('les codes amis ne sont pas filtrés', () => {
    let i = 0;
    const code = generateFriendCode(() => i++ % 10);
    expect(isValidFriendCode(code)).toBe(true);
    expect(isValidFriendCode('NAZ1NAZ1')).toBe(true);
  });
});
