import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type { schema } from './schema.js';

/** Base Drizzle, quel que soit le pilote (node-postgres en prod, PGlite en test). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
