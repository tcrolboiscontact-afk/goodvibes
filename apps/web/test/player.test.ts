import { describe, expect, it } from 'vitest';
import { choosePlayerKind } from '../src/lib/musickit.js';
import { isPlayableUrl } from '../src/lib/player.js';

describe('lecteur du MDJ', () => {
  it('MusicKit seulement si le serveur l’annonce, sinon lecteur du navigateur (défaut)', () => {
    expect(choosePlayerKind(null)).toBe('html-audio');
    expect(choosePlayerKind({})).toBe('html-audio');
    expect(choosePlayerKind({ musicKit: false })).toBe('html-audio');
    expect(choosePlayerKind({ musicKit: true })).toBe('musickit');
  });

  it('ne lit que des extraits https ; le catalogue de démo est simulé', () => {
    expect(isPlayableUrl('https://audio-ssl.itunes.apple.com/x.m4a')).toBe(true);
    expect(isPlayableUrl('fake-preview://demo/1')).toBe(false);
    expect(isPlayableUrl('http://insecure/x.m4a')).toBe(false);
    expect(isPlayableUrl(null)).toBe(false);
  });
});
