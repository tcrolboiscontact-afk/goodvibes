import { buildApp } from './app.js';
import { loadEnv } from './config.js';
import { createPgDb } from './db/client.js';
import { runMigrations } from './db/runMigrations.js';

const env = loadEnv();
await runMigrations(env.databaseUrl);
const { db, close: closeDb } = createPgDb(env.databaseUrl);
const { app } = await buildApp(db, env);

const shutdown = async () => {
  await app.close();
  await closeDb();
  process.exit(0);
};
process.on('unhandledRejection', (err) => app.log.error({ err }, 'unhandled rejection'));
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

await app.listen({ port: env.port, host: env.host });
