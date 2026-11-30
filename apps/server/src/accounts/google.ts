import { Google, decodeIdToken, generateCodeVerifier, generateState } from 'arctic';
import { DomainError } from '../errors.js';

/** Identité fournie par Google (OpenID Connect). */
export interface GoogleIdentity {
  sub: string;
  email: string | null;
  name: string | null;
}

/**
 * Connexion Google (OpenID Connect, flux « code » + PKCE, côté serveur). Aucun mot de passe stocké.
 * Le jeton d'identité est reçu directement du point d'accès jeton de Google (TLS) :
 * sa signature n'a pas besoin d'être revérifiée (OIDC Core §3.1.3.7).
 */
export interface GoogleAuth {
  start(): { url: string; state: string; codeVerifier: string };
  exchange(code: string, codeVerifier: string): Promise<GoogleIdentity>;
}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function createGoogleAuth(cfg: GoogleConfig): GoogleAuth {
  const google = new Google(cfg.clientId, cfg.clientSecret, cfg.redirectUri);
  return {
    start() {
      const state = generateState();
      const codeVerifier = generateCodeVerifier();
      const url = google.createAuthorizationURL(state, codeVerifier, ['openid', 'profile', 'email']);
      url.searchParams.set('prompt', 'select_account');
      return { url: url.toString(), state, codeVerifier };
    },
    async exchange(code, codeVerifier) {
      let claims: Record<string, unknown>;
      try {
        const tokens = await google.validateAuthorizationCode(code, codeVerifier);
        claims = decodeIdToken(tokens.idToken()) as Record<string, unknown>;
      } catch {
        throw new DomainError('UNAUTHORIZED', 'La connexion Google a échoué. Réessaie.');
      }
      if (typeof claims.sub !== 'string' || claims.aud !== cfg.clientId) {
        throw new DomainError('UNAUTHORIZED', 'Réponse Google invalide.');
      }
      return {
        sub: claims.sub,
        email: typeof claims.email === 'string' ? claims.email : null,
        name: typeof claims.name === 'string' ? claims.name : null,
      };
    },
  };
}
