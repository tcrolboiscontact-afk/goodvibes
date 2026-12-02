import type { PublicPlayer } from '@musicover/shared';
import { Avatar } from './Avatar.js';
import { StyledName, TitleTag } from './PlayerName.js';
import { BannerBackdrop } from './cosmetics/Banner.js';

interface Props {
  players: PublicPlayer[];
  meId: string;
  /** Affiche l'état de la sélection (phase SELECTION). */
  showSelection?: boolean;
}

export function PlayerList({ players, meId, showSelection }: Props) {
  return (
    <ul className="flex flex-col gap-2">
      {players.map((p) => (
        <li
          key={p.id}
          className={`flex min-h-12 items-center gap-3 ${p.banner ? 'relative isolate overflow-hidden rounded-xl px-2 py-1.5 text-white [&_.text-muted]:text-white/75' : ''}`}
        >
          {p.banner && <BannerBackdrop bannerKey={p.banner} />}
          <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={40} frame={p.frame} />
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
            <span className="flex w-full min-w-0 items-center gap-2">
              <span className="truncate">
                <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
              </span>
              {p.id === meId && <span className="shrink-0 text-xs text-muted">(toi)</span>}
              {p.isHost && (
                <span className="shrink-0 rounded-md border border-line px-1.5 text-xs">{p.isPlaying ? 'MDJ' : 'MDJ · écran principal'}</span>
              )}
            </span>
            <TitleTag titleKey={p.title} />
          </span>
          <span className="flex flex-col items-end gap-0.5 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-full ${p.connected ? 'bg-success' : 'bg-line'}`} />
              {p.connected ? 'connecté' : 'déconnecté'}
            </span>
            {p.isPlaying && !p.photoUrl && <span>sans photo</span>}
            {showSelection && p.isPlaying && <span>{p.selectionComplete ? 'sélection prête' : 'choisit…'}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
