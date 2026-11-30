import type { PublicPlayer, RevealData } from '@musicover/shared';
import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar.js';
import { Button, Card } from '../ui.js';

interface Props {
  reveal: RevealData;
  players: PublicPlayer[];
  meId: string;
}

/**
 * Révélation progressive : propriétaire, bonnes réponses, votes, points.
 * Les étapes s'enchaînent vite pour ne pas ralentir la partie.
 */
export function RevealPanel({ reveal, players, meId }: Props) {
  const [step, setStep] = useState(0);
  const [skippedSips, setSkippedSips] = useState(false);
  useEffect(() => {
    setStep(0);
    const timers = [1, 2, 3].map((s) => setTimeout(() => setStep(s), s * 900));
    return () => timers.forEach(clearTimeout);
  }, [reveal.roundNumber]);

  const byId = new Map(players.map((p) => [p.id, p]));
  const owner = byId.get(reveal.ownerId);
  const correct = new Set(reveal.correctVoterIds);
  const mySips = reveal.sips?.find((s) => s.playerId === meId);
  const myPoints = reveal.pointsDelta[meId] ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <p className="text-sm text-muted">Cette musique appartient à…</p>
        {owner && (
          <>
            <Avatar nickname={owner.nickname} photoUrl={owner.photoUrl} composition={owner.composition} size={96} />
            <p className="text-2xl font-semibold">{owner.id === meId ? 'Toi !' : owner.nickname}</p>
          </>
        )}
      </div>

      {step >= 1 && (
        <p className="text-center text-sm">
          {reveal.correctVoterIds.length === 0
            ? 'Personne ne l’a trouvé.'
            : `${reveal.correctVoterIds.length} bonne${reveal.correctVoterIds.length > 1 ? 's' : ''} réponse${reveal.correctVoterIds.length > 1 ? 's' : ''}.`}
        </p>
      )}

      {step >= 2 && (
        <Card>
          <h3 className="mb-2 text-sm font-medium text-muted">Votes</h3>
          {reveal.votes.length === 0 ? (
            <p className="text-sm text-muted">Aucun vote confirmé.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {reveal.votes.map((v) => {
                const voter = byId.get(v.voterId);
                const guessed = byId.get(v.guessedId);
                const ok = correct.has(v.voterId);
                return (
                  <li key={v.voterId} className="flex items-center gap-2 text-sm">
                    <span className="truncate">{voter?.nickname ?? '?'}</span>
                    <span aria-hidden className="text-muted">→</span>
                    <span className="truncate">{guessed?.nickname ?? '?'}</span>
                    <span className={`ml-auto text-xs font-semibold ${ok ? 'text-success' : 'text-muted'}`}>
                      {ok ? '✓ trouvé' : '✗'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {step >= 3 && (
        <p className="text-center text-lg font-semibold" aria-live="polite">
          {myPoints > 0 ? `+${myPoints} point${myPoints > 1 ? 's' : ''} pour toi` : 'Pas de point pour toi cette fois'}
        </p>
      )}

      {step >= 3 && mySips && !skippedSips && (
        <Card className="flex flex-col gap-2 text-center">
          <p className="font-medium">{mySips.reason}</p>
          <p className="text-xs text-muted">Avec modération. Tu peux toujours passer, sans pénalité.</p>
          <Button variant="secondary" onClick={() => setSkippedSips(true)}>
            Je passe
          </Button>
        </Card>
      )}
    </div>
  );
}
