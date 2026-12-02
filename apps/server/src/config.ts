import { DEFAULT_MAX_PLAYERS_PER_ROOM } from '@musicover/shared';
import { z } from 'zod';
import { MUSIC_SOURCES, type MusicSourceConfig } from './apple-music/source.js';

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
  /** Source des morceaux : itunes (défaut), apple-music, demo (hors ligne). */
  MUSIC_SOURCE: z.union([z.literal(''), z.enum(MUSIC_SOURCES)]).optional(),
  /** Apple Music API (Apple Developer Program). Aucune valeur par défaut : jamais de secret inventé. */
  APPLE_TEAM_ID: z.string().optional(),
  APPLE_KEY_ID: z.string().optional(),
  APPLE_PRIVATE_KEY_PATH: z.string().optional(),
  /** Connexion Google (comptes). Vides = bouton Google masqué. Aucune valeur par défaut. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** Notifications sur téléphone (Web Push). Vides = notifications masquées. `npx web-push generate-vapid-keys`. */
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),
  /** Dossier du build du front à servir (production). Vide = non servi. */
  WEB_DIST_DIR: z.string().optional(),
});

export interface AppConfig {
  publicBaseUrl?: string;
  devWebPort: number;
  music: MusicSourceConfig;
  google?: { clientId: string; clientSecret: string };
  vapid?: { publicKey: string; privateKey: string; subject: string };
  /** Cookies « Secure » (production, HTTPS). */
  secureCookies?: boolean;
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
    // Sans « / » final : sert à construire l'URI de redirection Google et les liens d'invitation.
    publicBaseUrl: e.PUBLIC_BASE_URL ? e.PUBLIC_BASE_URL.replace(/\/+$/, '') : undefined,
    devWebPort: e.DEV_WEB_PORT,
    music: {
      musicSource: e.MUSIC_SOURCE || undefined,
      apple:
        e.APPLE_TEAM_ID && e.APPLE_KEY_ID && e.APPLE_PRIVATE_KEY_PATH
          ? { teamId: e.APPLE_TEAM_ID, keyId: e.APPLE_KEY_ID, privateKeyPath: e.APPLE_PRIVATE_KEY_PATH }
          : undefined,
    },
    google:
      e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET
        ? { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET }
        : undefined,
    vapid:
      e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY
        ? {
            // Copier-coller : espaces et guillemets autour de la clé retirés.
            publicKey: e.VAPID_PUBLIC_KEY.trim().replace(/^["']|["']$/g, ''),
            privateKey: e.VAPID_PRIVATE_KEY.trim().replace(/^["']|["']$/g, ''),
            // Contact exigé par les services de push : adresse du site par défaut.
            subject: e.VAPID_SUBJECT || (e.PUBLIC_BASE_URL ? e.PUBLIC_BASE_URL.replace(/\/+$/, '') : 'mailto:contact@goodvibes.invalid'),
          }
        : undefined,
    secureCookies: e.NODE_ENV === 'production',
    corsOrigins: e.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
    maxPlayersPerRoom: e.MAX_PLAYERS_PER_ROOM,
    rateLimit: e.NODE_ENV !== 'test',
    webDistDir: e.WEB_DIST_DIR || undefined,
    logger: e.NODE_ENV !== 'test',
  };
}
