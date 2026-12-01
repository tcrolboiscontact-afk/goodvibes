import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
});
