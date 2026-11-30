/**
 * Démarrage de démonstration SANS PostgreSQL installé : base PGlite en mémoire (perdue à l'arrêt).
 * Réservé au développement et aux essais rapides. La cible reste PostgreSQL (`pnpm dev`).
 */
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { buildApp } from '../src/app.js';
import { findMigrationsDir } from '../src/db/migrationsDir.js';
import { schema } from '../src/db/schema.js';
import type { MusicSource } from '../src/apple-music/source.js';
import type { Db } from '../src/db/types.js';

const client = new PGlite();
const db = drizzle(client, { schema });
await migrate(db, { migrationsFolder: findMigrationsDir() });

const port = Number(process.env.PORT ?? 3000);
const { app } = await buildApp(db as unknown as Db, {
  publicBaseUrl: process.env.PUBLIC_BASE_URL || undefined,
  devWebPort: Number(process.env.DEV_WEB_PORT ?? 5173),
  music: { musicSource: (process.env.MUSIC_SOURCE as MusicSource | undefined) || 'itunes' },
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(','),
  maxPlayersPerRoom: 50,
  rateLimit: false,
  logger: true,
});
process.on('unhandledRejection', (err) => app.log.error({ err }, 'unhandled rejection'));
const shutdown = () => {
  void app.close().finally(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
await app.listen({ port, host: '0.0.0.0' });
console.log(`Serveur de démonstration (base en mémoire) sur le port ${port}`);
