/** Session joueur conservée localement, une par code de ROOM. Jamais envoyée ailleurs qu'au serveur Goodvibes. */
export interface StoredSession {
  playerId: string;
  token: string;
}

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const PREFIX = 'musicover.session.';

function isStoredSession(v: unknown): v is StoredSession {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as StoredSession).playerId === 'string' &&
    typeof (v as StoredSession).token === 'string'
  );
}

export function createSessionStore(storage: KeyValueStore) {
  return {
    get(code: string): StoredSession | null {
      try {
        const raw = storage.getItem(PREFIX + code);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        return isStoredSession(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    set(code: string, session: StoredSession): void {
      storage.setItem(PREFIX + code, JSON.stringify({ playerId: session.playerId, token: session.token }));
    },
    clear(code: string): void {
      storage.removeItem(PREFIX + code);
    },
  };
}

export const sessions = createSessionStore(
  typeof window !== 'undefined'
    ? window.localStorage
    : { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
);
