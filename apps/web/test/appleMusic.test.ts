import { describe, expect, it } from 'vitest';
import { safeAppleMusicHref } from '../src/lib/appleMusic.js';

describe('lien Apple Music', () => {
  it('accepte une page music.apple.com en https', () => {
    expect(safeAppleMusicHref('https://music.apple.com/fr/song/1440841766')).toBe(
      'https://music.apple.com/fr/song/1440841766',
    );
  });

  it('refuse le reste (absent, autre domaine, http, javascript:)', () => {
    expect(safeAppleMusicHref(null)).toBeNull();
    expect(safeAppleMusicHref('')).toBeNull();
    expect(safeAppleMusicHref('http://music.apple.com/fr/song/1')).toBeNull();
    expect(safeAppleMusicHref('https://music.apple.com.evil.test/fr/song/1')).toBeNull();
    expect(safeAppleMusicHref('javascript:alert(1)')).toBeNull();
    expect(safeAppleMusicHref('pas une url')).toBeNull();
  });
});
