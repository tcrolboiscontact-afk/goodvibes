import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync } from 'node:zlib';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestDb, testConfig } from './helpers.js';

/** Appli installable : le front de production ne doit jamais rester bloqué dans un cache. */
let app: FastifyInstance;
let closeDb: () => Promise<void>;

beforeAll(async () => {
  const dist = mkdtempSync(join(tmpdir(), 'gv-dist-'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Goodvibes</title>');
  writeFileSync(join(dist, 'sw.js'), 'self.addEventListener("fetch", () => {});');
  writeFileSync(join(dist, 'manifest.webmanifest'), '{"name":"Goodvibes"}');
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log(1);');
  writeFileSync(join(dist, 'assets', 'index-abc123.js.br'), brotliCompressSync('console.log(1);'));
  writeFileSync(join(dist, 'index.html.br'), brotliCompressSync('<!doctype html><title>Goodvibes</title>'));
  mkdirSync(join(dist, 'lounge'));
  writeFileSync(join(dist, 'lounge', 'club.webp'), 'image');
  const t = await createTestDb();
  closeDb = t.close;
  ({ app } = await buildApp(t.db, { ...testConfig, webDistDir: dist }));
  await app.ready();
});
afterAll(async () => {
  await app.close();
  await closeDb();
});

describe('appli installable', () => {
  it('sert le service worker et le manifeste sans cache', async () => {
    const sw = await app.inject({ method: 'GET', url: '/sw.js' });
    expect(sw.statusCode).toBe(200);
    expect(sw.headers['content-type']).toMatch(/javascript/);
    expect(sw.headers['cache-control']).toBe('no-cache');
    const manifest = await app.inject({ method: 'GET', url: '/manifest.webmanifest' });
    expect(manifest.statusCode).toBe(200);
    expect(manifest.headers['cache-control']).toBe('no-cache');
  });

  it('revérifie toujours les pages, y compris les liens profonds (invitations, CGU)', async () => {
    for (const url of ['/', '/ami/ABCD-1234', '/r/ABC123', '/CGU', '/confidentialites']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(200);
      expect(res.body).toContain('Goodvibes');
      expect(res.headers['cache-control'], url).toBe('no-cache');
    }
  });

  it('laisse les fichiers versionnés et l’API tels quels', async () => {
    const asset = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(asset.headers['cache-control']).not.toBe('no-cache');
    const api = await app.inject({ method: 'GET', url: '/api/inconnu' });
    expect(api.statusCode).toBe(404);
  });

  it('envoie la version compressée quand le navigateur l’accepte, avec le même cache', async () => {
    const headers = { 'accept-encoding': 'gzip, br' };
    const asset = await app.inject({ method: 'GET', url: '/assets/index-abc123.js', headers });
    expect(asset.headers['content-encoding']).toBe('br');
    expect(asset.headers['content-type']).toMatch(/javascript/);
    expect(asset.headers['cache-control']).toContain('immutable');
    expect(brotliDecompressSync(asset.rawPayload).toString()).toBe('console.log(1);');
    for (const url of ['/', '/r/ABC123']) {
      const page = await app.inject({ method: 'GET', url, headers });
      expect(page.headers['cache-control'], url).toBe('no-cache');
      expect(page.headers['content-type'], url).toMatch(/text\/html/);
      expect(brotliDecompressSync(page.rawPayload).toString()).toContain('Goodvibes');
    }
  });

  it('garde les images sept jours sur l’appareil', async () => {
    const image = await app.inject({ method: 'GET', url: '/lounge/club.webp' });
    expect(image.headers['cache-control']).toContain('max-age=604800');
  });
});
