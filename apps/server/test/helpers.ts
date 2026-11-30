import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { AppConfig } from '../src/config.js';
import { findMigrationsDir } from '../src/db/migrationsDir.js';
import { schema } from '../src/db/schema.js';
import type { Db } from '../src/db/types.js';

/** Base PostgreSQL en mémoire (PGlite) avec les migrations réelles appliquées. */
export async function createTestDb(): Promise<{ db: Db; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: findMigrationsDir() });
  return { db: db as unknown as Db, close: () => client.close() };
}

export const testConfig: AppConfig = {
  publicBaseUrl: 'http://musicover.test',
  devWebPort: 5173,
  // Les tests n'appellent jamais le réseau.
  music: { musicSource: 'demo' },
  corsOrigins: ['http://localhost:5173'],
  maxPlayersPerRoom: 50,
  rateLimit: false,
  logger: false,
};
