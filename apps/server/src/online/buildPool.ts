/**
 * Script CLI : construit ou complète le catalogue du mode en ligne sur DATABASE_URL.
 * `pnpm --filter @musicover/server pool:build` (le serveur le fait aussi seul, une fois par semaine).
 * Ajouter des morceaux : voir src/online/poolSources.ts.
 */
import { createPgDb } from '../db/client.js';
import { createPoolBuilder } from './poolBuilder.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL manquant (voir .env.example)');
  process.exit(1);
}
const { db, close } = createPgDb(url);
const log = {
  info: (obj: unknown, msg?: string) => console.log(msg ?? '', JSON.stringify(obj)),
  warn: (obj: unknown, msg?: string) => console.warn(msg ?? '', JSON.stringify(obj)),
};
try {
  const res = await createPoolBuilder(db, { log }).build();
  console.log(`Catalogue en ligne : ${res.added} morceaux ajoutés, ${res.rated} notés par Deezer.`);
} catch (err) {
  console.error('Échec :', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await close();
}
