import type { LeaderboardEntry, PublicPlayer } from '@musicover/shared';
import { Avatar } from '../Avatar.js';

const MEDAL: Record<number, { label: string; className: string }> = {
  1: { label: 'Or', className: 'bg-amber-400 text-black' },
  2: { label: 'Argent', className: 'bg-zinc-300 text-black' },
  3: { label: 'Bronze', className: 'bg-orange-700 text-white' },
};

interface Props {
  entries: LeaderboardEntry[];
  players: PublicPlayer[];
  meId: string;
  /** Points gagnés à la dernière révélation (animation). */
  deltas?: Record<string, number>;
  compact?: boolean;
}

/** Classement permanent. Le rang est écrit en toutes lettres (pas seulement la couleur). */
export function Leaderboard({ entries, players, meId, deltas, compact }: Props) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const list = compact ? entries.slice(0, 5) : entries;
  return (
    <ol className="flex flex-col gap-1.5" aria-label="Classement">
      {list.map((e) => {
        const p = byId.get(e.playerId);
        if (!p) return null;
        const medal = MEDAL[e.rank];
        const delta = deltas?.[e.playerId];
        return (
          <li
            key={e.playerId}
            className={`flex min-h-11 items-center gap-2 rounded-lg px-2 ${e.playerId === meId ? 'bg-surface' : ''}`}
          >
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${medal?.className ?? 'border border-line'}`}
              title={medal ? `${e.rank}e — ${medal.label}` : `${e.rank}e`}
            >
              {e.rank}
            </span>
            <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={28} />
            <span className="min-w-0 flex-1 truncate text-sm">
              {p.nickname}
              {p.status === 'LEFT' && <span className="text-xs text-muted"> (parti)</span>}
            </span>
            {delta ? (
              <span className="animate-pulse text-xs font-semibold text-success">+{delta}</span>
            ) : null}
            <span className="w-8 text-right font-semibold tabular-nums">{e.score}</span>
          </li>
        );
      })}
    </ol>
  );
}
