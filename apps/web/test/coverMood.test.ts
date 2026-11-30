import { describe, expect, it } from 'vitest';
import { dominantFromPixels, moodColor, rgbToHsl } from '../src/lib/coverMood.js';

/** Luminance relative WCAG d'une couleur HSL (s, l en %). */
function luminanceFromHsl(h: number, s: number, l: number): number {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(f(0)) + 0.7152 * lin(f(8)) + 0.0722 * lin(f(4));
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe('fond adapté à la pochette', () => {
  it('extrait la teinte dominante en ignorant gris, noir et blanc', () => {
    const px: number[] = [];
    for (let i = 0; i < 50; i++) px.push(220, 40, 40, 255); // rouge vif
    for (let i = 0; i < 50; i++) px.push(128, 128, 128, 255); // gris
    for (let i = 0; i < 50; i++) px.push(0, 0, 0, 255); // noir
    const c = dominantFromPixels(new Uint8ClampedArray(px))!;
    expect(Math.round(c.h)).toBe(0);
    expect(dominantFromPixels(new Uint8ClampedArray([0, 0, 0, 255]))).toBeNull();
  });

  it('plafonne la saturation et fixe la luminosité (pas de couleurs criardes)', () => {
    expect(moodColor(rgbToHsl(255, 0, 200), 'dark')).toMatch(/^hsl\(\d+ 40% 15%\)$/);
    expect(moodColor(rgbToHsl(255, 0, 200), 'light')).toMatch(/^hsl\(\d+ 40% 92%\)$/);
  });

  it('contraste du texte conforme WCAG AA pour toutes les teintes', () => {
    const fgDark = 0.904; // #f4f4f5 (texte, thème sombre)
    const mutedDark = 0.352; // #a1a1aa
    const fgLight = 0.006; // #111113 (texte, thème clair)
    for (let h = 0; h < 360; h += 15) {
      const darkBg = luminanceFromHsl(h, 40, 15);
      const lightBg = luminanceFromHsl(h, 40, 92);
      expect(contrast(fgDark, darkBg)).toBeGreaterThan(4.5);
      expect(contrast(mutedDark, darkBg)).toBeGreaterThan(4.5);
      expect(contrast(fgLight, lightBg)).toBeGreaterThan(4.5);
    }
  });
});
