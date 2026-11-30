import type { CurrentVote, PublicPlayer } from '@musicover/shared';
import { useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import type { StoredSession } from '../../lib/session.js';
import { Avatar } from '../Avatar.js';
import { Button, Notice } from '../ui.js';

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
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Choisis un joueur">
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
              className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition ${
                isSel ? 'border-accent bg-accent/15' : 'border-line'
              } disabled:cursor-default`}
            >
              <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={56} />
              <span className="w-full truncate text-center text-xs">{p.nickname}</span>
              {isSel && <span className="text-[10px] font-semibold text-accent">{locked ? 'Vote confirmé' : 'Mon choix'}</span>}
            </button>
          );
        })}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {locked ? (
        <Notice>Vote confirmé : il est définitif. Attends la révélation…</Notice>
      ) : (
        canVote && (
          <Button onClick={confirm} disabled={!selected} busy={busy}>
            Confirmer mon vote
          </Button>
        )
      )}
    </div>
  );
}
