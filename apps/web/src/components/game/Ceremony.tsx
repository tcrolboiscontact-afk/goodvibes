import type { LeaderboardEntry, PublicGameState, PublicPlayer } from '@musicover/shared';
import { useEffect, useState } from 'react';
import { playVictorySound } from '../../lib/victorySound.js';
import { useCelebrationMusic } from '../../lib/celebrationMusic.js';
import type { StoredSession } from '../../lib/session.js';
import { ChampionSpotlight } from './ChampionSpotlight.js';
import { useSteps } from '../../lib/motion.js';
import { Artwork } from '../Artwork.js';
import { Avatar } from '../Avatar.js';
import { Confetti } from './Confetti.js';
import { DrumIcon, SpeakerIcon, SpeakerOffIcon } from './icons.js';
import { MEDAL } from './Leaderboard.js';
import { StyledName, TitleTag } from '../PlayerName.js';
import { AppleMusicLink } from '../brand/AppleMusicLink.js';

interface Props {
  game: PublicGameState;
  players: PublicPlayer[];
  meId?: string;
  variant: 'main' | 'phone';
  /** Appareil qui diffuse le son (MDJ) : joue la fanfare puis la musique de fête. */
  playSound?: boolean;
  /** Nécessaire pour demander la musique de fête au serveur (MDJ). */
  session?: StoredSession;
  code?: string;
}

/**
 * Étapes : 0 podium vide → 1 3e → 2 2e → 3 noir, projecteur et roulement de tambour (long)
 * → 4 champion(s) en plein écran (halo, couronne, confettis, fanfare) → 5 podium complet + statistiques.
 */
const STEP_DELAYS = [900, 1500, 1500, 3500, 5500] as const;

function podiumGroups(entries: LeaderboardEntry[]): LeaderboardEntry[][] {
  const ranks = [...new Set(entries.map((e) => e.rank))].sort((a, b) => a - b).slice(0, 3);
  return ranks.map((r) => entries.filter((e) => e.rank === r));
}

const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);

export function Ceremony({ game, players, meId, variant, playSound = false, session, code }: Props) {
  const step = useSteps('ceremony', STEP_DELAYS);
  // Musique de fête après la fanfare, uniquement sur l'appareil qui diffuse le son.
  const music = useCelebrationMusic(code ?? '', session ?? { playerId: '', token: '' }, playSound && !!session && !!code && step >= 5);
  useEffect(() => {
    if (step === 4 && playSound) playVictorySound();
  }, [step, playSound]);
  const [showRecap, setShowRecap] = useState(false);
  const byId = new Map(players.map((p) => [p.id, p]));
  const groups = podiumGroups(game.leaderboard);
  const [first, second, third] = groups;
  const main = variant === 'main';
  const me = meId ? game.leaderboard.find((e) => e.playerId === meId) : undefined;
  const coWinners = (first?.length ?? 0) > 1;

  // Ordre d'affichage du podium : 2e à gauche, 1er au centre, 3e à droite.
  const slots: Array<{ group?: LeaderboardEntry[]; place: 1 | 2 | 3; visible: boolean; height: string }> = [
    { group: second, place: 2, visible: step >= 2, height: main ? 'h-[13vh]' : 'h-20' },
    { group: first, place: 1, visible: step >= 4, height: main ? 'h-[18vh]' : 'h-28' },
    { group: third, place: 3, visible: step >= 1, height: main ? 'h-[9vh]' : 'h-14' },
  ];

  const personal = (() => {
    if (!me) return null;
    if (me.rank === 1) return coWinners ? 'Champion ex aequo !' : 'Tu es champion !';
    return `Tu termines ${ordinal(me.rank)} !`;
  })();

  return (
    <div className={`flex w-full flex-col items-center ${main ? 'h-full justify-center gap-4' : 'gap-5'}`}>
      {/* Fond de fin : dégradé discret violet foncé vers le noir. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10" style={{ background: 'linear-gradient(180deg, #2a1245 0%, #160a26 45%, #000 100%)' }} />
      {music.track && (
        <button
          type="button"
          onClick={music.toggleMute}
          className="fixed bottom-4 left-4 z-30 flex min-h-10 max-w-[70vw] items-center gap-2 rounded-full bg-white/10 px-3 text-xs text-white/80 backdrop-blur"
          aria-label={music.muted ? 'Remettre la musique' : 'Couper la musique'}
        >
          {music.muted ? <SpeakerOffIcon width={16} height={16} /> : <SpeakerIcon width={16} height={16} />}
          <span className="truncate">
            {music.track.chosenBy ? `Musique de victoire de ${music.track.chosenBy} : ` : ''}
            {music.track.title} · {music.track.artistName}
          </span>
        </button>
      )}
      {step >= 5 && <Confetti count={120} durationMs={3000} />}
      {(step === 3 || step === 4) && first && (
        <ChampionSpotlight champions={first} players={players} suspense={step === 3} main={main} />
      )}
      <h2 className={`mc-fade-in font-semibold ${main ? 'text-3xl' : 'text-2xl'}`}>
        {step < 3 ? 'Le podium…' : coWinners ? 'Les champions !' : 'Le champion !'}
      </h2>

      <div className={`flex w-full items-end justify-center ${main ? 'max-w-4xl gap-6' : 'gap-2'}`}>
        {slots.map(({ group, place, visible, height }) => {
          const medal = MEDAL[place]!;
          return (
            <div key={place} className="flex flex-1 flex-col items-center gap-2">
              <div className={`flex min-h-24 flex-wrap items-end justify-center gap-2 ${main ? 'min-h-[16vh]' : ''}`}>
                {visible &&
                  group?.map((e) => {
                    const p = byId.get(e.playerId);
                    if (!p) return null;
                    return (
                      <div key={e.playerId} className={`flex flex-col items-center gap-1 ${place === 1 ? 'mc-flip' : 'mc-land'}`}>
                        <span className={`rounded-full ${p.frame ? '' : `ring-4 ${medal.ring}`}`}>
                          <Avatar
                            nickname={p.nickname}
                            photoUrl={p.photoUrl}
                            composition={p.composition}
                            frame={p.frame}
                            size={main ? (place === 1 ? 96 : 68) : place === 1 ? 64 : 48}
                          />
                        </span>
                        <span className={`max-w-32 truncate font-semibold ${main ? 'text-xl' : 'text-sm'}`}>
                          <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
                        </span>
                        <TitleTag titleKey={p.title} size={main ? 'sm' : 'xs'} />
                        <span className={`text-muted tabular-nums ${main ? 'text-lg' : 'text-xs'}`}>{e.score} pts</span>
                      </div>
                    );
                  })}
                {place === 1 && step === 3 && (
                  <span className="mc-drumroll" role="img" aria-label="Roulement de tambour">
                    <DrumIcon width={main ? 72 : 40} height={main ? 72 : 40} />
                  </span>
                )}
              </div>
              <div
                className={`mc-rise flex w-full items-start justify-center rounded-t-xl pt-2 font-bold ${height} ${medal.badge}`}
                aria-label={`Marche ${ordinal(place)}`}
              >
                <span className={main ? 'text-2xl' : 'text-lg'}>{group ? ordinal(group[0]!.rank) : ordinal(place)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {step >= 5 && personal && (
        <p className="mc-pop text-center text-2xl font-semibold" aria-live="polite">
          {personal}
        </p>
      )}

      {step >= 5 && game.final && (
        <div className={`mc-slide-up w-full gap-3 ${main ? 'flex max-w-5xl justify-center gap-2 [&>*]:w-40 [&>*]:min-w-0' : 'grid grid-cols-1'}`}>
          {game.final.stats
            .filter((s) => s.playerIds.length > 0)
            .map((s) => (
              <div key={s.key} className={`flex flex-col gap-1 rounded-xl border border-line bg-surface text-center ${main ? 'p-2' : 'p-3'}`}>
                <span className={`font-semibold ${main ? 'text-base' : 'text-sm'}`}>{s.title}</span>
                <span className="flex flex-wrap justify-center gap-1">
                  {s.playerIds.map((id) => {
                    const p = byId.get(id);
                    return p ? <Avatar key={id} nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={32} /> : null;
                  })}
                </span>
                <span className="text-sm">{s.playerIds.map((id) => byId.get(id)?.nickname).join(', ')}</span>
                {!main && <span className="text-xs text-muted">{s.description}</span>}
                {s.explanation && <span className={`text-xs ${main ? 'line-clamp-3 text-[11px] leading-tight' : ''}`}>{s.explanation}</span>}
              </div>
            ))}
        </div>
      )}

      {!main && step >= 5 && game.final && (
        <div className="w-full">
          <button
            type="button"
            className="min-h-12 w-full rounded-xl border border-line text-sm"
            aria-expanded={showRecap}
            onClick={() => setShowRecap((v) => !v)}
          >
            {showRecap ? 'Masquer le récapitulatif' : 'Voir le récapitulatif complet'}
          </button>
          {showRecap && (
            <ol className="mc-fade-in mt-3 flex flex-col gap-2">
              {game.final.rounds.map((r) => {
                const owner = byId.get(r.ownerId);
                return (
                  <li key={r.roundNumber} className="flex items-center gap-3 rounded-xl border border-line p-2">
                    <Artwork url={r.artworkUrl} seed={r.title} size={44} alt={`Pochette de ${r.title}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {r.artistName} · à {owner?.nickname ?? '?'}
                      </span>
                      <AppleMusicLink url={r.appleMusicUrl} variant="inline" />
                    </span>
                    <span className="text-right text-xs text-muted">
                      {r.status === 'skipped' ? 'passé' : `${r.correctVoterIds.length} trouvé${r.correctVoterIds.length > 1 ? 's' : ''}`}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
