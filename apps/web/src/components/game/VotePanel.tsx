import type { CurrentVote, PublicPlayer } from '@musicover/shared';
import { useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import { haptic } from '../../lib/motion.js';
import type { StoredSession } from '../../lib/session.js';
import { Avatar } from '../Avatar.js';
import { CheckIcon, LockIcon } from './icons.js';
import { Button, Notice } from '../ui.js';
import { StyledName } from '../PlayerName.js';

interface Props {
  code: string;
  session: StoredSession;
  players: PublicPlayer[];
  roundNumber: number;
  currentVote: CurrentVote | null;
  canVote: boolean;
  onVoted: () => void;
}

/** Vote : choix modifiable jusqu'à la confirmation, puis verrouillé. Les votes des autres restent secrets. */
export function VotePanel({ code, session, players, roundNumber, currentVote, canVote, onVoted }: Props) {
  const vote = currentVote?.roundNumber === roundNumber ? currentVote : null;
  const [choice, setChoice] = useState<string | null>(vote?.guessedPlayerId ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = vote?.confirmed === true;
  const selected = locked ? vote.guessedPlayerId : choice;

  async function pick(id: string) {
    if (locked || !canVote) return;
    haptic(8);
    setChoice(id);
    setError(null);
    try {
      await api.vote(code, session, id);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirm() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await api.confirmVote(code, session, selected);
      haptic([12, 40, 12]);
      onVoted();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const candidates = players.filter((p) => p.status !== 'EXCLUDED' && p.isPlaying);

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">À qui appartient cette musique ?</h2>
      {!canVote && <Notice>Tu ne peux plus voter dans cette partie.</Notice>}
      <div className={`grid gap-3 ${candidates.length > 4 ? 'grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-label="Choisis un joueur">
        {candidates.map((p) => {
          const isSel = selected === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={isSel}
              disabled={locked || !canVote}
              onClick={() => pick(p.id)}
              className={`relative flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 p-3 transition active:scale-95 ${
                isSel ? 'border-accent bg-accent/15' : 'border-line'
              } ${locked && !isSel ? 'opacity-40' : ''} disabled:cursor-default`}
            >
              <Avatar nickname={p.nickname} photoUrl={p.photoUrl} frame={p.frame} composition={p.composition} size={candidates.length > 4 ? 64 : 80} />
              <span className="w-full truncate text-center text-sm font-medium">
                <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
              </span>
              {isSel && (
                <span className="mc-pop absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-accent text-xs text-white" aria-hidden>
                  {locked ? <LockIcon width={14} height={14} /> : <CheckIcon width={14} height={14} />}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {locked ? (
        <p className="mc-pop rounded-2xl bg-accent/15 p-4 text-center font-medium" role="status">Vote verrouillé. Place à la révélation.</p>
      ) : (
        canVote && (
          <Button onClick={confirm} disabled={!selected} busy={busy}>
            {selected ? 'Confirmer mon vote' : 'Choisis un joueur'}
          </Button>
        )
      )}
    </div>
  );
}
