import type { PublicPlayer } from '@musicover/shared';
import { useMemo } from 'react';
import { laneOf, type DisplayedEmote } from '../../lib/emotes.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import { Avatar } from '../Avatar.js';
import { EmoteArt } from '../cosmetics/EmoteArt.js';

interface Props {
  items: DisplayedEmote[];
  players: PublicPlayer[];
  variant: 'phone' | 'main';
}

/**
 * Calque d'affichage des emotes : chaque emote apparaît collée à la photo (ou à l'initiale)
 * et au pseudo de son auteur, puis s'envole. Purement décoratif pour les lecteurs d'écran.
 * Avec prefers-reduced-motion : pile fixe, sans mouvement, qui disparaît après quelques secondes.
 */
export function EmoteLayer({ items, players, variant }: Props) {
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const reduce = prefersReducedMotion();
  if (items.length === 0) return null;
  const main = variant === 'main';
  const avatar = main ? 52 : 28;

  const bubble = (e: DisplayedEmote) => {
    const p = byId.get(e.playerId);
    return (
      <span className="flex items-center gap-1.5 rounded-full bg-black/55 py-1 pr-3 pl-1 text-white shadow-lg backdrop-blur">
        <span className="relative">
          {p ? (
            <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={avatar} />
          ) : (
            <span className="block rounded-full bg-white/20" style={{ width: avatar, height: avatar }} />
          )}
          <span className="absolute -top-2 -right-3 leading-none drop-shadow">
            <EmoteArt emoteKey={e.emote} size={main ? 40 : 24} />
          </span>
        </span>
        <span className={`ml-2 max-w-[9rem] truncate font-medium ${main ? 'text-xl' : 'text-xs'}`}>
          {p?.nickname ?? ''}
        </span>
      </span>
    );
  };

  if (reduce) {
    return (
      <div
        aria-hidden
        className={`pointer-events-none fixed z-30 flex flex-col items-end gap-2 ${
          main ? 'right-[clamp(320px,30vw,500px)] bottom-24' : 'right-3 bottom-24'
        }`}
      >
        {items.map((e) => (
          <span key={e.id}>{bubble(e)}</span>
        ))}
      </div>
    );
  }

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {items.map((e) => {
        const lane = laneOf(e.id);
        // Téléphone : moitié droite, au-dessus du bouton. Écran principal : zone centrale, hors classement.
        const position = main
          ? { left: `calc(8% + ${lane * 52}%)`, bottom: '10%' }
          : { right: `calc(12px + ${lane * 40}%)`, bottom: '88px' };
        return (
          <span key={e.id} className={main ? 'mc-emote-rise-main absolute' : 'mc-emote-rise absolute'} style={position}>
            {bubble(e)}
          </span>
        );
      })}
    </div>
  );
}
