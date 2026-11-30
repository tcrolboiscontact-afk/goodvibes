import { useEffect, useState } from 'react';

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

/** Couleur dominante « colorée » d'une image (pixels très sombres, très clairs ou gris ignorés). */
export function dominantFromPixels(data: Uint8ClampedArray): Hsl | null {
  let x = 0;
  let y = 0;
  let sTotal = 0;
  let lTotal = 0;
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const { h, s, l } = rgbToHsl(data[i]!, data[i + 1]!, data[i + 2]!);
    if (data[i + 3]! < 128 || l < 0.08 || l > 0.95) continue;
    const w = s * s + 0.02;
    const rad = (h * Math.PI) / 180;
    x += Math.cos(rad) * w;
    y += Math.sin(rad) * w;
    sTotal += s * w;
    lTotal += l * w;
    weight += w;
  }
  if (weight === 0) return null;
  const h = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return { h, s: sTotal / weight, l: lTotal / weight };
}

export function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return { h, s, l };
}

/**
 * Couleur d'ambiance : teinte de la pochette, saturation plafonnée (pas de couleurs criardes)
 * et luminosité fixée pour garder un contraste AA avec le texte (clair sur sombre, sombre sur clair).
 */
export function moodColor(c: Hsl, theme: 'dark' | 'light'): string {
  const s = Math.min(c.s, 0.4) * 100;
  const l = theme === 'dark' ? 15 : 92;
  return `hsl(${Math.round(c.h)} ${Math.round(s)}% ${l}%)`;
}

/** Teinte de repli dérivée d'un texte (catalogue de démo, CORS bloqué). */
export function seedHue(seed: string): Hsl {
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return { h, s: 0.3, l: 0.5 };
}

function loadDominant(url: string): Promise<Hsl | null> {
  return new Promise((resolve) => {
    const img = new Image();
    // Pochettes Apple : servies avec CORS ; sinon getImageData échoue et on se replie.
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 32, 32);
        resolve(dominantFromPixels(ctx.getImageData(0, 0, 32, 32).data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

const cache = new Map<string, Hsl | null>();

/** Couleur d'ambiance de la pochette en cours (null = fond neutre). */
export function useCoverMood(artworkUrl: string | null | undefined, seed: string | undefined): string | null {
  const theme = typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  const [hsl, setHsl] = useState<Hsl | null>(null);
  useEffect(() => {
    if (!artworkUrl) {
      setHsl(seed ? seedHue(seed) : null);
      return;
    }
    if (cache.has(artworkUrl)) {
      setHsl(cache.get(artworkUrl) ?? (seed ? seedHue(seed) : null));
      return;
    }
    let cancelled = false;
    void loadDominant(artworkUrl).then((c) => {
      cache.set(artworkUrl, c);
      if (!cancelled) setHsl(c ?? (seed ? seedHue(seed) : null));
    });
    return () => {
      cancelled = true;
    };
  }, [artworkUrl, seed]);
  return hsl ? moodColor(hsl, theme) : null;
}
