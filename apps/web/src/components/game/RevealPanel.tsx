import type { PublicPlayer, RevealData } from '@musicover/shared';
import { useState } from 'react';
import { useCountUp, useSteps } from '../../lib/motion.js';
import { Avatar } from '../Avatar.js';
import { ArrowRightIcon, CheckIcon, XIcon } from './icons.js';
import { Button } from '../ui.js';
import { StyledName } from '../PlayerName.js';

interface Props {
  reveal: RevealData;
  players: PublicPlayer[];
  meId?: string;
  variant?: 'phone' | 'main';
}

/**
 * Révélation progressive et rythmée :
 * 1. suspense, 2. propriétaire (photo qui se retourne), 3. bonnes réponses mises en évidence,
 * 4. votes qui se posent, 5. points qui s'incrémentent (le classement se réordonne à côté).
 */
const STEPS = [700, 900, 800, 900] as const;

export function RevealPanel({ reveal, players, meId, variant = 'phone' }: Props) {
  const step = useSteps(reveal.roundNumber, STEPS);
  const [skippedSips, setSkippedSips] = useState(false);
  const byId = new Map(players.map((p) => [p.id, p]));
  const owner = byId.get(reveal.ownerId);
  const correct = new Set(reveal.correctVoterIds);
  const mySips = meId ? reveal.sips?.find((s) => s.playerId === meId) : undefined;
  const myPoints = meId ? (reveal.pointsDelta[meId] ?? 0) : 0;
  const shownPoints = useCountUp(step >= 4 ? myPoints : 0);
  const main = variant === 'main';
  const avatar = main ? 200 : 104;

  return (
    <div className={`flex flex-col items-center ${main ? 'gap-6' : 'gap-4'}`}>
      <p className={`text-muted ${main ? 'text-2xl' : 'text-sm'}`}>Cette musique appartient à…</p>

      <div className="flex flex-col items-center gap-2" style={{ minHeight: avatar + 44 }}>
        {step >= 1 && owner ? (
          <>
            <span className="mc-flip rounded-full ring-4 ring-accent">
              <Avatar nickname={owner.nickname} photoUrl={owner.photoUrl} composition={owner.composition} size={avatar} frame={owner.frame} />
            </span>
            <p className={`mc-fade-in font-semibold ${main ? 'text-5xl' : 'text-2xl'}`}>
              {owner.id === meId ? 'Toi !' : <StyledName nickname={owner.nickname} effect={owner.nameEffect} vip={owner.vip} />}
            </p>
          </>
        ) : (
          <span
            className="mc-pulse-soft flex items-center justify-center rounded-full bg-line text-muted"
            style={{ width: avatar, height: avatar, fontSize: avatar * 0.4 }}
            aria-hidden
          >
            ?
          </span>
        )}
      </div>

      {step >= 2 && (
        <p className={`mc-slide-up text-center ${main ? 'text-2xl' : 'text-base'}`}>
          {reveal.correctVoterIds.length === 0
            ? 'Personne ne l’a trouvé !'
            : `${reveal.correctVoterIds.length} bonne${reveal.correctVoterIds.length > 1 ? 's' : ''} réponse${reveal.correctVoterIds.length > 1 ? 's' : ''}`}
        </p>
      )}

      {step >= 3 && (
        <ul className={`flex flex-wrap justify-center ${main ? 'max-w-4xl gap-4' : 'gap-3'}`} aria-label="Votes">
          {reveal.votes.map((v, i) => {
            const voter = byId.get(v.voterId);
            const guessed = byId.get(v.guessedId);
            const ok = correct.has(v.voterId);
            return (
              <li
                key={v.voterId}
                className={`mc-land flex items-center gap-1.5 rounded-full border px-2 py-1 ${
                  ok ? 'border-success bg-success/15' : 'border-line opacity-80'
                }`}
                style={{ animationDelay: `${i * 90}ms` }}
              >
                {voter && <Avatar nickname={voter.nickname} photoUrl={voter.photoUrl} composition={voter.composition} size={main ? 40 : 28} />}
                <ArrowRightIcon width={14} height={14} className="text-muted" />
                {guessed && <Avatar nickname={guessed.nickname} photoUrl={guessed.photoUrl} composition={guessed.composition} size={main ? 40 : 28} />}
                <span className="sr-only">
                  {voter?.nickname} a voté {guessed?.nickname} : {ok ? 'trouvé' : 'raté'}
                </span>
                <span className={`text-xs font-semibold ${ok ? 'text-success' : 'text-muted'}`}>{ok ? <CheckIcon width={14} height={14} aria-label="juste" /> : <XIcon width={14} height={14} aria-label="faux" />}</span>
              </li>
            );
          })}
          {reveal.votes.length === 0 && <li className="text-sm text-muted">Aucun vote confirmé.</li>}
        </ul>
      )}

      {step >= 4 && !main && meId && (
        <p className="mc-pop text-center text-xl font-semibold" aria-live="polite">
          {myPoints > 0 ? `+${shownPoints} point${myPoints > 1 ? 's' : ''} pour toi` : 'Pas de point pour toi cette fois'}
        </p>
      )}

      {step >= 4 && main && reveal.ownerPoints > 0 && owner && (
        <p className="mc-pop text-2xl">
          {owner.nickname} gagne <strong>+{reveal.ownerPoints}</strong> en se cachant
        </p>
      )}

      {step >= 4 && mySips && !skippedSips && (
        <div className="mc-slide-up flex w-full flex-col gap-2 rounded-xl border border-line bg-surface p-3 text-center">
          <p className="font-medium">{mySips.reason}</p>
          <p className="text-xs text-muted">Avec modération. Tu peux toujours passer, sans pénalité.</p>
          <Button variant="secondary" onClick={() => setSkippedSips(true)}>
            Je passe
          </Button>
        </div>
      )}
    </div>
  );
}
