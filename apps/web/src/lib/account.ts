import type { AccountAchievements, AccountStats, CompositionItem, EquippedCosmetics } from '@musicover/shared';
import { useCallback, useEffect, useState } from 'react';
import { ApiRequestError } from './api.js';
import type { StoredSession } from './session.js';

export interface Account {
  email: string | null;
  nickname: string;
  photoUrl: string | null;
  composition: CompositionItem[];
  /** Titre et effet de pseudo équipés (garde-robe). */
  equipped: EquippedCosmetics;
  /** Code ami à partager (8 caractères). */
  friendCode: string;
  /** Identifiant de connexion sans Google (null : pas de mot de passe). */
  username: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  /** Image vue par les autres : la photo, ou l'avatar (choisi, ou faute de photo). */
  pictureUrl: string;
  picture: 'photo' | 'avatar';
}

/** Jeton CSRF de la session de compte (en mémoire uniquement). */
let csrfToken: string | null = null;

export async function call<T>(method: string, url: string, body?: BodyInit, contentType?: string, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...extra };
  if (contentType) headers['content-type'] = contentType;
  if (method !== 'GET' && csrfToken) headers['x-csrf-token'] = csrfToken;
  const res = await fetch(url, { method, headers, body, credentials: 'same-origin' });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
    throw new ApiRequestError(res.status, err?.error ?? 'UNKNOWN', err?.message ?? 'Une erreur est survenue.');
  }
  return (await res.json()) as T;
}

export const accountApi = {
  config: () => call<{ google: boolean }>('GET', '/api/auth/config'),
  /** Compte sans Google (identifiant + mot de passe). Ouvre la session (cookie httpOnly). */
  register: (username: string, password: string) =>
    call('POST', '/api/auth/register', JSON.stringify({ username, password }), 'application/json'),
  login: (username: string, password: string) =>
    call('POST', '/api/auth/login', JSON.stringify({ username, password }), 'application/json'),
  /** Compte Google : ajoute un identifiant et un mot de passe. */
  addPassword: (username: string, password: string) =>
    call('POST', '/api/account/password', JSON.stringify({ username, password }), 'application/json'),
  changePassword: (currentPassword: string, newPassword: string) =>
    call('PUT', '/api/account/password', JSON.stringify({ currentPassword, newPassword }), 'application/json'),
  unlinkGoogle: () => call('DELETE', '/api/account/google'),
  async me(): Promise<Account | null> {
    try {
      const r = await call<{ account: Account; csrfToken: string }>('GET', '/api/account');
      csrfToken = r.csrfToken;
      return r.account;
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) return null;
      throw err;
    }
  },
  updateNickname: (nickname: string) => call('PATCH', '/api/account', JSON.stringify({ nickname }), 'application/json'),
  setPhoto: (blob: Blob) => call('PUT', '/api/account/photo', blob, blob.type || 'image/jpeg'),
  setComposition: (items: CompositionItem[]) =>
    call('PUT', '/api/account/composition', JSON.stringify({ items }), 'application/json'),
  /** Statistiques de toutes les parties terminées du compte. */
  stats: () => call<AccountStats>('GET', '/api/account/stats'),
  /** Succès (progression) et cosmétiques équipés. */
  achievements: () => call<AccountAchievements>('GET', '/api/account/achievements'),
  /** Garde-robe : équipe ou retire (null) un titre et un effet de pseudo débloqués. */
  equip: (equipped: EquippedCosmetics) => call('PUT', '/api/account/cosmetics', JSON.stringify(equipped), 'application/json'),
  clearHistory: () => call('DELETE', '/api/account/history'),
  logout: () => call('POST', '/api/auth/logout'),
  remove: () => call('DELETE', '/api/account'),
  /** Copie la photo et les accessoires du compte pour cette ROOM (le profil n'est pas modifié). */
  applyToRoom: (code: string, s: StoredSession) =>
    call<{ ok: true; applied: boolean }>('POST', `/api/rooms/${encodeURIComponent(code)}/players/me/apply-account-profile`, undefined, undefined, {
      authorization: `Bearer ${s.playerId}.${s.token}`,
    }),
};

const GOOGLE_HINT_KEY = 'musicover.googleEnabled';

function readGoogleHint(): boolean {
  try {
    return localStorage.getItem(GOOGLE_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Configuration de connexion, avec 3 essais (serveur gratuit endormi ou en redémarrage). En cas
 * d'échec, la dernière valeur connue est gardée au lieu de masquer le bouton Google.
 */
async function loadAuthConfig(): Promise<{ google: boolean }> {
  for (let i = 0; i < 3; i++) {
    try {
      const cfg = await accountApi.config();
      try {
        localStorage.setItem(GOOGLE_HINT_KEY, cfg.google ? '1' : '0');
      } catch {
        // stockage indisponible (navigation privée) : sans conséquence
      }
      return cfg;
    } catch {
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return { google: readGoogleHint() };
}

/** Compte connecté (null = invité) et disponibilité de la connexion Google. */
export function useAccount() {
  const [account, setAccount] = useState<Account | null>(null);
  // Dernière valeur connue : le bouton Google ne disparaît pas si le serveur se réveille ou redémarre.
  const [googleEnabled, setGoogleEnabled] = useState(() => readGoogleHint());
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const [cfg, me] = await Promise.all([loadAuthConfig(), accountApi.me().catch(() => null)]);
    setGoogleEnabled(cfg.google);
    setAccount(me);
    setLoading(false);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { account, googleEnabled, loading, refresh };
}
