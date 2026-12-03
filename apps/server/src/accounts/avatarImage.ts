import { AVATAR_CANVAS, AVATAR_HEAD_BOX, avatarDrawList, layerGradient, type AvatarConfig } from '@musicover/shared';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

/**
 * Image d'un avatar illustré (03/12/2026) : les couches WebP du dossier public sont empilées par le
 * serveur en une seule petite image, mise en cache (mémoire + navigateur, adresse immuable).
 * Pastille : 256 x 256 (≈ 12 Ko) ; en pied : 320 x 480 (≈ 25 Ko).
 */

/** Dossier des couches : le build du front en production, sinon le dossier public du dépôt. */
export function avatarAssetsDir(webDistDir?: string): string | null {
  const candidates = [
    webDistDir && resolve(webDistDir, 'avatar/v2'),
    resolve(process.cwd(), '../web/public/avatar/v2'),
    resolve(process.cwd(), 'apps/web/public/avatar/v2'),
  ].filter((p): p is string => !!p);
  return candidates.find((p) => existsSync(p)) ?? null;
}

const SIZES = { head: 256, full: { width: 320, height: 480 } } as const;
const CACHE_MAX = 400;

export function createAvatarImages(dir: string | null) {
  const files = new Map<string, Promise<Buffer>>();
  const rendered = new Map<string, Promise<Buffer>>();

  /** Pixels bruts RGBA d'une couche (lus une fois). */
  function layer(file: string): Promise<Buffer> {
    let p = files.get(file);
    if (!p) {
      if (!dir) return Promise.reject(new Error('Dossier des avatars introuvable'));
      const ext = file.endsWith('-mask') ? 'png' : 'webp';
      p = readFile(resolve(dir, `${file}.${ext}`)).then((b) => sharp(b).ensureAlpha().resize(AVATAR_CANVAS.width, AVATAR_CANVAS.height).raw().toBuffer());
      p.catch(() => files.delete(file));
      files.set(file, p);
    }
    return p;
  }

  async function compose(cfg: AvatarConfig): Promise<Buffer> {
    const { width, height } = AVATAR_CANVAS;
    const out = Buffer.alloc(width * height * 4);
    for (const l of avatarDrawList(cfg)) {
      const grad = layerGradient(l, cfg);
      const lut = grad ? Array.from({ length: 256 }, (_, v) => grad.table(v / 255)) : null;
      const src = await layer(l.file);
      const mask = l.mask ? await layer(l.mask) : null;
      for (let i = 0; i < src.length; i += 4) {
        let a = src[i + 3]!;
        if (mask) a = (a * mask[i + 3]!) / 255;
        if (a === 0) continue;
        let r = src[i]!;
        let g = src[i + 1]!;
        let b = src[i + 2]!;
        if (lut) [r, g, b] = lut[r]!;
        // Superposition « source sur destination » (alpha non prémultiplié).
        const sa = a / 255;
        const da = out[i + 3]! / 255;
        const oa = sa + da * (1 - sa);
        out[i] = Math.round((r * sa + out[i]! * da * (1 - sa)) / oa);
        out[i + 1] = Math.round((g * sa + out[i + 1]! * da * (1 - sa)) / oa);
        out[i + 2] = Math.round((b * sa + out[i + 2]! * da * (1 - sa)) / oa);
        out[i + 3] = Math.round(oa * 255);
      }
    }
    return out;
  }

  async function render(cfg: AvatarConfig, crop: 'head' | 'full', code: string): Promise<Buffer> {
    const k = `${code}|${crop}`;
    let p = rendered.get(k);
    if (p) {
      rendered.delete(k);
      rendered.set(k, p);
      return p;
    }
    p = (async () => {
      const raw = await compose(cfg);
      const img = sharp(raw, { raw: { width: AVATAR_CANVAS.width, height: AVATAR_CANVAS.height, channels: 4 } });
      if (crop === 'head') {
        const { x, y, size } = AVATAR_HEAD_BOX;
        // Pastille : fond doux derrière la tête (les images rondes restent lisibles partout).
        // (sharp redimensionne avant d'incruster : la tête est mise à la taille finale d'abord.)
        const head = await img.extract({ left: x, top: y, width: size, height: size }).resize(SIZES.head, SIZES.head).png().toBuffer();
        return sharp({ create: { width: SIZES.head, height: SIZES.head, channels: 4, background: '#2b2440' } })
          .composite([{ input: head }])
          .webp({ quality: 82 })
          .toBuffer();
      }
      return img.resize(SIZES.full.width, SIZES.full.height).webp({ quality: 82, alphaQuality: 90 }).toBuffer();
    })();
    p.catch(() => rendered.delete(k));
    rendered.set(k, p);
    while (rendered.size > CACHE_MAX) rendered.delete(rendered.keys().next().value!);
    return p;
  }

  return { render, available: () => !!dir };
}
export type AvatarImages = ReturnType<typeof createAvatarImages>;
