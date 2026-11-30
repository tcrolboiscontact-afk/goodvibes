import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config.js';

describe('configuration de production', () => {
  it('PUBLIC_BASE_URL sans « / » final (URI de redirection Google exacte), CORS à une seule adresse, cookies Secure', () => {
    const env = loadEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://exemple',
      PUBLIC_BASE_URL: 'https://musicover.onrender.com/',
      CORS_ORIGINS: 'https://musicover.onrender.com',
      GOOGLE_CLIENT_ID: 'id-de-test',
      GOOGLE_CLIENT_SECRET: 'valeur-de-test',
    });
    expect(env.publicBaseUrl).toBe('https://musicover.onrender.com');
    expect(env.corsOrigins).toEqual(['https://musicover.onrender.com']);
    expect(env.secureCookies).toBe(true);
    expect(env.google).toEqual({ clientId: 'id-de-test', clientSecret: 'valeur-de-test' });
  });
});
