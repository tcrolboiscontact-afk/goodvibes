import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { friendsApi, useFriends } from '../lib/friends.js';
import { onlineApi } from '../lib/online.js';

/**
 * Invitation d'un ami dans sa ROOM : bandeau en bas de l'écran, sur toutes les pages
 * sauf pendant une partie (pour ne pas gêner le vote).
 */
export function InvitationBanner() {
  const { data, refresh } = useFriends();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  // Invitation en ligne d'abord : la salle d'attente ne dure que quelques dizaines de secondes.
  const online = pathname.startsWith('/en-ligne') ? undefined : data?.onlineInvitations?.find((i) => new Date(i.expiresAt).getTime() > Date.now());
  const room = data?.invitations[0];
  const inv = online ? { id: online.id, fromNickname: online.fromNickname } : room;
  if (!inv || pathname.startsWith('/room/') || pathname.startsWith('/r/')) return null;

  async function dismiss() {
    if (!inv) return;
    setBusy(true);
    if (online) await onlineApi.dismissInvitation(online.id).catch(() => undefined);
    else await friendsApi.dismissInvitation(inv.id).catch(() => undefined);
    await refresh();
    setBusy(false);
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="status"
        className="mc-slide-up flex w-full max-w-md flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface p-3 shadow-2xl"
      >
        <p className="min-w-48 flex-1 text-sm">
          <strong>{inv.fromNickname}</strong> {online ? 't’invite dans sa partie en ligne.' : 't’invite dans sa partie.'}
        </p>
        <button type="button" disabled={busy} onClick={dismiss} className="ml-auto min-h-11 px-2 text-sm text-muted">
          Plus tard
        </button>
        <button
          type="button"
          onClick={() => navigate(online ? '/en-ligne' : `/r/${room!.roomCode}`)}
          className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-white"
        >
          Rejoindre
        </button>
      </div>
    </div>
  );
}
