import { describe, expect, it } from 'vitest';
import { isIos } from '../src/lib/installApp.js';

describe('isIos', () => {
  it('reconnaît iPhone et iPad (même iPadOS déguisé en Mac)', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5)).toBe(true);
  });
  it('ignore Android et les ordinateurs', () => {
    expect(isIos('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile', 5)).toBe(false);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0)).toBe(false);
    expect(isIos('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131', 0)).toBe(false);
  });
});
