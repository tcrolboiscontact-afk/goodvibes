import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiRequestError, errorMessage } from '../lib/api.js';
import { friendsApi, useFriends } from '../lib/friends.js';
import type { StoredSession } from '../lib/session.js';
import { FriendRow } from './FriendRow.js';
import { Card, Notice } from './ui.js';

/** Lobby : inviter ses amis dans la ROOM en un geste (demande de Tim, 01/12/2026). */
export function InviteFriendsCard({ code, session }: { code: string; session: StoredSession }) {
  const { data } = useFriends();
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [here, setHere] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    friendsApi
      .invited(code, session)
      .then((r) => setInvited(new Set(r.invited)))
      .catch(() => undefined);
  }, [code, session, data !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return null;

  async function invite(userId: string) {
    setError(null);
    try {
      await friendsApi.invite(code, session, userId);
      setInvited((s) => new Set(s).add(userId));
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) setHere((s) => new Set(s).add(userId));
      else setError(errorMessage(err));
    }
  }

  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted">Inviter des amis</h2>
      {error && <Notice tone="error">{error}</Notice>}
      {data.friends.length === 0 ? (
        <p className="text-sm text-muted">
          Pas encore d’amis.{' '}
          <Link to="/amis" className="underline">
            Ajouter un ami
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {data.friends.map((f) => {
            const state = here.has(f.userId) ? 'Déjà là' : invited.has(f.userId) ? 'Invité' : null;
            return (
              <li key={f.userId}>
                <FriendRow friend={f}>
                  {state ? (
                    <span className="px-2 text-sm text-muted">{state}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void invite(f.userId)}
                      className="min-h-10 rounded-xl bg-accent px-3 text-sm font-semibold text-white"
                    >
                      Inviter
                    </button>
                  )}
                </FriendRow>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
