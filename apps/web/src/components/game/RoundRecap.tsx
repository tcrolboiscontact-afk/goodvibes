import type { PublicPlayer, RevealData } from '@musicover/shared';
import { ArrowRightIcon, CheckIcon, XIcon } from './icons.js';
import { Avatar } from '../Avatar.js';
import { StyledName } from '../PlayerName.js';

interface Props {
  reveal: RevealData;
  players: PublicPlayer[];
  meId?: string;
  variant?: 'phone' | 'main';
}

/**
 * Récapitulatif de la manche (pendant la transition) : propriétaire et ses points en tête,
 * puis chaque votant : pour qui il a voté, juste ou faux (icône + texte), points gagnés.
 * Les non-votants sont indiqués « pas de vote ».
 */
export function RoundRecap({ reveal, players, meId, variant = 'phone' }: Props) {
  const main = variant === 'main';
  const byId = new Map(players.map((p) => [p.id, p]));
  const owner = byId.get(reveal.ownerId);
  const votes = new Map(reveal.votes.map((v) => [v.voterId, v.guessedId]));
  const correct = new Set(reveal.correctVoterIds);
  const voters = players.filter((p) => p.isPlaying && p.status !== 'EXCLUDED' && p.id !== reveal.ownerId);
  const size = main ? 40 : 32;
  const text = main ? 'text-lg' : 'text-sm';

  return (
    <div className="mc-fade-in flex w-full flex-col gap-2" aria-label={`Récapitulatif de la manche ${reveal.roundNumber}`}>
      {owner && (
        <div className={`flex items-center gap-3 rounded-xl bg-accent/15 px-3 py-2 ${text}`}>
          <Avatar nickname={owner.nickname} photoUrl={owner.photoUrl} composition={owner.composition} size={size} frame={owner.frame} />
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold">{owner.id === meId ? 'Toi' : <StyledName nickname={owner.nickname} effect={owner.nameEffect} vip={owner.vip} />}</span>
            <span className="text-muted"> (propriétaire du morceau)</span>
          </span>
          <span className="font-semibold tabular-nums">+{reveal.ownerPoints}</span>
        </div>
      )}
      <table className={`w-full border-separate border-spacing-y-1 ${text}`}>
        <thead className="sr-only">
          <tr>
            <th>Joueur</th>
            <th>A voté pour</th>
            <th>Résultat</th>
            <th>Points</th>
          </tr>
        </thead>
        <tbody>
          {voters.map((p) => {
            const guessed = votes.has(p.id) ? byId.get(votes.get(p.id)!) : undefined;
            const ok = correct.has(p.id);
            const points = reveal.pointsDelta[p.id] ?? 0;
            return (
              <tr key={p.id} className={p.id === meId ? 'bg-surface' : ''}>
                <td className="rounded-l-lg py-1 pl-2">
                  <span className="flex items-center gap-2">
                    <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={size} />
                    <span className="max-w-28 truncate">{p.id === meId ? 'Toi' : <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />}</span>
                  </span>
                </td>
                <td className="py-1">
                  {guessed ? (
                    <span className="flex items-center gap-2">
                      <ArrowRightIcon width={14} height={14} className="shrink-0 text-muted" />
                      <Avatar nickname={guessed.nickname} photoUrl={guessed.photoUrl} composition={guessed.composition} size={size - 8} />
                      <span className="max-w-24 truncate">{guessed.nickname}</span>
                    </span>
                  ) : (
                    <span className="text-muted italic">pas de vote</span>
                  )}
                </td>
                <td className="py-1 text-center">
                  {ok ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-success"><CheckIcon width={14} height={14} />juste</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted"><XIcon width={14} height={14} />{guessed ? 'faux' : 'pas de vote'}</span>
                  )}
                </td>
                <td className="rounded-r-lg py-1 pr-2 text-right font-semibold tabular-nums">{points > 0 ? `+${points}` : '0'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
