import { DEFAULT_MAX_PLAYERS_PER_ROOM } from '@musicover/shared';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL manquant (voir .env.example)'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  /** URL publique des liens d'invitation (production, tunnel). Vide = détection de l'IP locale. */
  PUBLIC_BASE_URL: z.union([z.literal(''), z.string().url()]).optional(),
  DEV_WEB_PORT: z.coerce.number().int().positive().default(5173),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  MAX_PLAYERS_PER_ROOM: z.coerce.number().int().min(3).default(DEFAULT_MAX_PLAYERS_PER_ROOM),
  /** Dossier du build du front à servir (production). Vide = non servi. */
  WEB_DIST_DIR: z.string().optional(),
});

export interface AppConfig {
  publicBaseUrl?: string;
  devWebPort: number;
  corsOrigins: string[];
  maxPlayersPerRoom: number;
  rateLimit: boolean;
  webDistDir?: string;
  logger: boolean;
}

export interface ServerEnv extends AppConfig {
  databaseUrl: string;
  port: number;
  host: string;
}

export function loadEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration invalide : ${details}`);
  }
  const e = parsed.data;
  return {
    databaseUrl: e.DATABASE_URL,
    port: e.PORT,
    host: e.HOST,
    publicBaseUrl: e.PUBLIC_BASE_URL || undefined,
    devWebPort: e.DEV_WEB_PORT,
    corsOrigins: e.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
    maxPlayersPerRoom: e.MAX_PLAYERS_PER_ROOM,
    rateLimit: e.NODE_ENV !== 'test',
    webDistDir: e.WEB_DIST_DIR || undefined,
    logger: e.NODE_ENV !== 'test',
  };
}
