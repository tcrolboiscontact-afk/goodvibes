import { PRESENCE_PING_MS, type FriendProfile, type FriendsOverview } from '@musicover/shared';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { accountApi, call } from './account.js';
import { ApiRequestError } from './api.js';
import type { StoredSession } from './session.js';

const json = (body: unknown) => JSON.stringify(body);
const bearer = (s: StoredSession) => ({ authorization: `Bearer ${s.playerId}.${s.token}` });

/** API des amis (demande de Tim, 01/12/2026). Les mutations passent le jeton CSRF du compte. */
export const friendsApi = {
  overview: () => call<FriendsOverview>('GET', '/api/friends'),
  add: (code: string) =>
    call<{ status: 'PENDING' | 'ACCEPTED' }>('POST', '/api/friends/requests', json({ code }), 'application/json'),
  accept: (id: string) => call('POST', `/api/friends/requests/${id}/accept`),
  drop: (id: string) => call('DELETE', `/api/friends/requests/${id}`),
  remove: (userId: string) => call('DELETE', `/api/friends/${userId}`),
  profile: (userId: string) => call<FriendProfile>('GET', `/api/friends/${userId}`),
  dismissInvitation: (id: string) => call('DELETE', `/api/friends/invitations/${id}`),
  invite: (code: string, s: StoredSession, userId: string) =>
    call('POST', `/api/rooms/${encodeURIComponent(code)}/invitations`, json({ userId }), 'application/json', bearer(s)),
  invited: (code: string, s: StoredSession) =>
    call<{ invited: string[] }>(
      'GET',
      `/api/rooms/${encodeURIComponent(code)}/invitations`,
      undefined,
      undefined,
      bearer(s),
    ),
};

interface FriendsState {
  /** null : pas connecté à un compte (ou pas encore chargé). */
  data: FriendsOverview | null;
  refresh: () => Promise<void>;
}

const FriendsContext = createContext<FriendsState>({ data: null, refresh: async () => undefined });

/**
 * Charge la liste d'amis et les invitations, puis la rafraîchit toutes les 30 s tant que la page
 * est visible. Cet appel sert aussi de signal de présence « en ligne » pour les amis.
 */
export function FriendsProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FriendsOverview | null>(null);
  const loggedOut = useRef(false);
  const location = useLocation();

  const refresh = useCallback(async () => {
    try {
      setData(await friendsApi.overview());
      loggedOut.current = false;
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        loggedOut.current = true;
        setData(null);
      }
    }
  }, []);

  // Changement de page (connexion, compte…) : on revérifie, en rechargeant aussi le jeton CSRF.
  useEffect(() => {
    void accountApi
      .me()
      .then((me) => {
        if (me) return refresh();
        loggedOut.current = true;
        setData(null);
      })
      .catch(() => undefined);
  }, [location.pathname, refresh]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible' && !loggedOut.current) void refresh();
    };
    const t = setInterval(tick, PRESENCE_PING_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  return <FriendsContext.Provider value={{ data, refresh }}>{children}</FriendsContext.Provider>;
}

export const useFriends = () => useContext(FriendsContext);
