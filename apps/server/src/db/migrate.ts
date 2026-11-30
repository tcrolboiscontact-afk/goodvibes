/** Script CLI : applique les migrations sur DATABASE_URL. */
import { runMigrations } from './runMigrations.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL manquant (voir .env.example)');
  process.exit(1);
}
try {
  await runMigrations(url);
  console.log('Migrations appliquées');
} catch (err) {
  console.error('Échec des migrations :', err instanceof Error ? err.message : err);
  process.exit(1);
}
