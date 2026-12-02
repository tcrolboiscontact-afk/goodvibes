import type { FriendPresence, FriendSummary } from '@musicover/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Avatar } from './Avatar.js';
import { StyledName, TitleTag } from './PlayerName.js';

const PRESENCE: Record<FriendPresence, { label: string; dot: string }> = {
  in_game: { label: 'En partie', dot: 'bg-[#d946ef]' },
  online: { label: 'En ligne', dot: 'bg-success' },
  offline: { label: 'Hors ligne', dot: 'bg-line' },
};

export function presenceLabel(f: FriendSummary): string {
  return f.presence === 'in_game' && f.room ? `En partie · ROOM ${f.room.code}` : PRESENCE[f.presence].label;
}

/** Photo avec pastille de présence. */
export function FriendAvatar({ friend, size = 44 }: { friend: FriendSummary; size?: number }) {
  return (
    <span className="relative shrink-0">
      <Avatar nickname={friend.nickname} photoUrl={friend.photoUrl} size={size} frame={friend.equipped.frame} />
      <span
        aria-hidden
        className={`absolute right-0 bottom-0 size-3.5 rounded-full border-2 border-bg ${PRESENCE[friend.presence].dot}`}
      />
    </span>
  );
}

/** Ligne d'ami : photo, pseudo stylé, titre, présence, actions à droite. */
export function FriendRow({ friend, to, children }: { friend: FriendSummary; to?: string; children?: ReactNode }) {
  const body = (
    <>
      <FriendAvatar friend={friend} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium">
            <StyledName nickname={friend.nickname} effect={friend.equipped.nameEffect} vip={friend.equipped.vip} />
          </span>
          <TitleTag titleKey={friend.equipped.title} />
        </span>
        <span className={`truncate text-xs ${friend.presence === 'offline' ? 'text-muted' : 'text-fg'}`}>
          {presenceLabel(friend)}
        </span>
      </div>
    </>
  );
  return (
    <div className="flex min-h-16 items-center gap-3">
      {to ? (
        <Link
          to={to}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl"
          aria-label={`Profil de ${friend.nickname}`}
        >
          {body}
        </Link>
      ) : (
        body
      )}
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}
