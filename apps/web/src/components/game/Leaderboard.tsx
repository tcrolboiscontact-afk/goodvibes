import type { LeaderboardEntry, PublicPlayer } from '@musicover/shared';
import { useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion, useCountUp } from '../../lib/motion.js';
import { Avatar } from '../Avatar.js';
import { StyledName, TitleTag } from '../PlayerName.js';
import { BannerBackdrop } from '../cosmetics/Banner.js';

export const MEDAL: Record<number, { label: string; ring: string; badge: string }> = {
  1: { label: 'Or', ring: 'ring-amber-400', badge: 'bg-amber-400 text-black' },
  2: { label: 'Argent', ring: 'ring-zinc-300', badge: 'bg-zinc-300 text-black' },
  3: { label: 'Bronze', ring: 'ring-orange-600', badge: 'bg-orange-600 text-white' },
};

interface Props {
  entries: LeaderboardEntry[];
  players: PublicPlayer[];
  meId?: string;
  /** Points gagnés à la dernière révélation. */
  deltas?: Record<string, number>;
  /** Grand format (écran principal) avec hiérarchie visuelle. */
  variant?: 'compact' | 'full' | 'big';
  limit?: number;
}

/** Anime le déplacement des lignes quand le classement change (technique FLIP). */
function useFlip(keys: string[]) {
  const signature = keys.join('|');
  const refs = useRef(new Map<string, HTMLElement>());
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const reduce = prefersReducedMotion();
    for (const [key, el] of refs.current) {
      const top = el.getBoundingClientRect().top;
      const before = last.current.get(key);
      if (!reduce && before !== undefined && Math.abs(before - top) > 1) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
          duration: 600,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        });
      }
      last.current.set(key, top);
    }
  }, [signature]);
  return (key: string) => (el: HTMLElement | null) => {
    if (el) refs.current.set(key, el);
    else refs.current.delete(key);
  };
}

function Score({ value, className }: { value: number; className?: string }) {
  const v = useCountUp(value);
  return <span className={`tabular-nums ${className ?? ''}`}>{v}</span>;
}

/** Classement permanent. Le rang est écrit en chiffres (jamais seulement par la couleur). */
export function Leaderboard({ entries, players, meId, deltas, variant = 'full', limit }: Props) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const list = limit ? entries.slice(0, limit) : entries;
  const ref = useFlip(list.map((e) => e.playerId));
  const big = variant === 'big';

  return (
    <ol className={`flex flex-col ${big ? 'gap-2' : 'gap-1.5'}`} aria-label="Classement">
      {list.map((e) => {
        const p = byId.get(e.playerId);
        if (!p) return null;
        // Hiérarchie visuelle seulement une fois des points marqués.
        const scored = e.score > 0;
        const medal = scored ? MEDAL[e.rank] : undefined;
        const delta = deltas?.[e.playerId];
        const first = scored && e.rank === 1;
        const size = big ? (first ? 64 : medal ? 48 : 40) : variant === 'compact' ? 26 : 32;
        // Bannière : classements complets seulement (pas dans la version compacte des téléphones).
        const banner = variant !== 'compact' ? p.banner : null;
        return (
          <li
            key={e.playerId}
            ref={ref(e.playerId)}
            className={`flex items-center rounded-xl ${big ? 'gap-3 px-3' : 'gap-2 px-2'} ${
              big ? (first ? 'min-h-20 bg-amber-400/10' : medal ? 'min-h-16 bg-surface' : 'min-h-12') : 'min-h-11'
            } ${e.playerId === meId ? 'bg-accent/15' : ''} ${banner ? 'relative isolate overflow-hidden text-white [&_.text-muted]:text-white/75' : ''}`}
          >
            {banner && <BannerBackdrop bannerKey={banner} />}
            <span
              className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${
                big ? (first ? 'size-10 text-lg' : 'size-8 text-sm') : 'size-7 text-xs'
              } ${medal?.badge ?? 'border border-line'}`}
              title={medal ? `${e.rank}e · ${medal.label}` : `${e.rank}e`}
            >
              {e.rank}
            </span>
            <span className={`rounded-full ${medal && !p.frame ? `ring-2 ${medal.ring}` : ''}`}>
              <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={size} frame={p.frame} />
            </span>
            <span
              className={`flex min-w-0 flex-1 ${big ? 'items-center gap-3' : 'flex-col items-start'} ${big ? (first ? 'text-2xl font-semibold' : medal ? 'text-xl' : 'text-lg') : 'text-sm'}`}
            >
              <span className="max-w-full truncate">
                <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
                {p.status === 'LEFT' && <span className="text-xs text-muted"> (parti)</span>}
              </span>
              {variant !== 'compact' && <TitleTag titleKey={p.title} size={big ? 'sm' : 'xs'} />}
            </span>
            {delta ? (
              <span key={`${e.playerId}-${delta}`} className={`mc-pop font-semibold text-success ${big ? 'text-lg' : 'text-xs'}`}>
                +{delta}
              </span>
            ) : null}
            <Score
              value={e.score}
              className={`text-right font-semibold ${big ? (first ? 'w-14 text-3xl' : 'w-12 text-2xl') : 'w-8'}`}
            />
          </li>
        );
      })}
    </ol>
  );
}
