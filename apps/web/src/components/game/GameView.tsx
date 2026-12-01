import { INTERMISSION_DURATION_MS, REVEAL_DURATION_MS, VOTING_DURATION_MS } from '@musicover/shared';
import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import { api } from '../../lib/api.js';
import { PHONE_DISPLAY, useEmotes } from '../../lib/emotes.js';
import { useHostPlayer } from '../../lib/useHostPlayer.js';
import type { RoomContext } from '../../pages/RoomLayout.js';
import { Artwork } from '../Artwork.js';
import { AppleMusicLink } from '../brand/AppleMusicLink.js';
import { EmoteLayer } from '../emotes/EmoteLayer.js';
import { EmotePicker } from '../emotes/EmotePicker.js';
import { NewAchievements } from '../NewAchievements.js';
import { Notice } from '../ui.js';
import { Ceremony } from './Ceremony.js';
import { Countdown, useRemaining } from './Countdown.js';
import { HostAudio } from './HostAudio.js';
import { PhoneAudio } from './PhoneAudio.js';
import { HostControls } from './HostControls.js';
import { Leaderboard } from './Leaderboard.js';
import { RevealPanel } from './RevealPanel.js';
import { RoundRecap } from './RoundRecap.js';
import { MoodBackground } from './MoodBackground.js';
import { VotePanel } from './VotePanel.js';
import { TrophyIcon } from './icons.js';

const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);

/**
 * Écran de partie sur téléphone. L'action principale (écoute, vote, révélation) occupe l'écran ;
 * le rang du joueur reste visible en permanence en haut, le classement complet s'ouvre en panneau.
 */
export function GameView({ room }: { room: RoomContext }) {
  const { state, privateState, session, code, isHost, me, socket } = room;
  const [showBoard, setShowBoard] = useState(false);
  const hostPlayer = useHostPlayer(code, session, isHost);
  const emotes = useEmotes(socket.socket, PHONE_DISPLAY);
  const game = state?.game;
  const remaining = useRemaining(
    game && !game.paused ? game.deadlineAt : null,
    socket.clockOffset,
    game?.paused ? game.pausedRemainingMs : null,
  );
  if (!state || !game) return null;

  const { clockOffset } = socket;
  const frozen = game.paused ? game.pausedRemainingMs : null;
  const canVote = (me?.status === 'CONNECTED' || me?.status === 'DISCONNECTED') && me?.isPlaying === true;
  const myEntry = game.leaderboard.find((e) => e.playerId === session.playerId);
  const players = state.players.filter((p) => p.isPlaying);
  const finished = game.phase === 'FINISHED';

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
    <div className="flex min-w-0 flex-col gap-4">
      {!finished && <MoodBackground artworkUrl={game.song?.artworkUrl} seed={game.song?.title} />}
      {/* Barre du haut : manche, temps restant, mon rang (toujours visible) */}
      {!finished && (
        <header className="sticky top-0 z-10 -mx-5 flex items-center justify-between gap-2 bg-black/20 px-5 py-2 backdrop-blur md:-mx-8 md:px-8 lg:mx-0 lg:rounded-2xl lg:px-4">
          <span className="text-sm text-muted">
            Manche {game.roundNumber}/{game.totalRounds}
          </span>
          {remaining !== null && game.phase !== 'PLAYING' && (
            <span className="text-sm tabular-nums" aria-hidden>
              {Math.ceil(remaining / 1000)} s
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowBoard(true)}
            className="flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm lg:pointer-events-none"
            aria-label="Voir le classement complet"
          >
            <TrophyIcon width={18} height={18} />
            {myEntry ? `${ordinal(myEntry.rank)} · ${myEntry.score} pt${myEntry.score > 1 ? 's' : ''}` : 'Classement'}
          </button>
        </header>
      )}

      {game.paused && <Notice>Partie en pause{isHost ? '' : ' : le MDJ va reprendre'}. Tout est conservé.</Notice>}

      {game.song && (game.phase === 'PLAYING' || game.phase === 'VOTING') && (
        <div
          key={`song-${game.roundNumber}`}
          className={`flex items-center gap-4 ${game.phase === 'PLAYING' ? 'flex-col text-center' : ''}`}
        >
          <div className="mc-pop">
            <Artwork
              url={game.song.artworkUrl}
              seed={game.song.title}
              size={game.phase === 'PLAYING' ? 240 : 72}
              alt="Pochette du morceau"
            />
          </div>
          <div className="min-w-0">
            <p className={`mc-slide-up truncate font-semibold ${game.phase === 'PLAYING' ? 'text-2xl' : 'text-lg'}`}>
              {game.song.title}
            </p>
            <p className="mc-slide-up truncate text-muted" style={{ animationDelay: '100ms' }}>
              {game.song.artistName}
            </p>
            {/* Le MDJ diffuse le son : pas de lien pendant l'écoute, quitter la page couperait l'extrait. */}
            <AppleMusicLink
              url={game.song.appleMusicUrl}
              clickable={!(isHost && game.phase === 'PLAYING')}
              className="mt-1"
            />
          </div>
        </div>
      )}

      {game.phase === 'PLAYING' && (
        <div className="flex flex-col items-center gap-3">
          {game.playbackStarted ? (
            <Countdown
              deadlineAt={game.deadlineAt}
              clockOffset={clockOffset}
              totalMs={game.listeningDurationMs ?? 30_000}
              label="Écoute bien…"
              frozenMs={frozen}
              size={96}
            />
          ) : (
            <p className="mc-pulse-soft text-lg text-muted">Préparez-vous, l’extrait arrive…</p>
          )}
          <p className="text-center text-sm text-muted">À qui appartient cette musique ?</p>
        </div>
      )}

      {game.phase === 'VOTING' && (
        <>
          <Countdown
            deadlineAt={game.deadlineAt}
            clockOffset={clockOffset}
            totalMs={VOTING_DURATION_MS}
            label="Pour voter"
            frozenMs={frozen}
          />
          {me?.isPlaying ? (
            <VotePanel
              key={game.roundNumber}
              code={code}
              session={session}
              players={state.players}
              roundNumber={game.roundNumber}
              currentVote={privateState?.currentVote ?? null}
              canVote={canVote && !game.paused}
              onVoted={() => undefined}
            />
          ) : null}
          <p className="text-center text-xs text-muted">
            {game.confirmedVoterIds.length}/{players.length} votes confirmés
          </p>
        </>
      )}

      {(game.phase === 'REVEAL' || game.phase === 'INTERMISSION') && game.reveal && (
        <div key={`reveal-${game.roundNumber}`} className="flex flex-col items-center gap-4">
          {game.phase === 'INTERMISSION' ? (
            <>
              <h2 className="text-lg font-semibold">Récap de la manche {game.roundNumber}</h2>
              <RoundRecap reveal={game.reveal} players={state.players} meId={session.playerId} />
            </>
          ) : (
            <RevealPanel reveal={game.reveal} players={state.players} meId={session.playerId} />
          )}
          <Countdown
            deadlineAt={game.deadlineAt}
            clockOffset={clockOffset}
            totalMs={game.phase === 'INTERMISSION' ? INTERMISSION_DURATION_MS : REVEAL_DURATION_MS}
            label={game.phase === 'INTERMISSION' ? 'Prochaine manche' : 'Révélation'}
            frozenMs={frozen}
          />
          <div className="w-full rounded-2xl border border-line p-2">
            <Leaderboard
              entries={game.leaderboard}
              players={state.players}
              meId={session.playerId}
              deltas={game.reveal.pointsDelta}
              variant="compact"
              limit={5}
            />
          </div>
        </div>
      )}

      {finished && (
        <Ceremony
          game={game}
          players={state.players}
          meId={session.playerId}
          variant="phone"
          playSound={isHost && me?.isPlaying === true}
          code={code}
          session={session}
        />
      )}
      {finished && <NewAchievements keys={privateState?.newAchievements ?? []} />}

      {/* Mode téléphones seuls : les autres joueurs entendent aussi l'extrait, calé sur le MDJ. */}
      {!isHost && !finished && (
        <PhoneAudio playback={privateState?.phonePlayback ?? null} paused={game.paused} clockOffset={clockOffset} />
      )}

      {/* Le lecteur reste monté toute la partie : il coupe le son dès que la phase change. */}
      {isHost && (
        <HostAudio
          game={game}
          playback={privateState?.hostPlayback ?? null}
          clockOffset={clockOffset}
          sendPlayback={socket.sendPlayback}
          player={hostPlayer ?? undefined}
        />
      )}
      {isHost && !finished && <HostControls code={code} session={session} game={game} players={state.players} />}
      {isHost && finished && (
        <button
          type="button"
          className="min-h-12 rounded-xl bg-fg text-bg font-medium"
          onClick={() => {
            if (window.confirm('Lancer une nouvelle partie dans cette ROOM ? Les joueurs et les photos sont conservés ; les musiques, les votes et les scores de cette partie seront effacés.')) void api.newGame(code, session);
          }}
        >
          Nouvelle partie
        </button>
      )}
      {isHost && finished && (
        <button
          type="button"
          className="min-h-12 rounded-xl border border-line text-sm"
          onClick={() => {
            if (window.confirm('Fermer la ROOM ? Le récapitulatif ne sera plus consultable et les photos seront supprimées.')) {
              void api.closeRoom(code, session);
            }
          }}
        >
          Fermer la ROOM
        </button>
      )}

      {/* Emotes en direct : calque d'affichage + bouton « Réagir » (espace réservé en bas de page). */}
      <div aria-hidden className="h-16" />
      <EmoteLayer items={emotes.items} players={state.players} variant="phone" />
      <EmotePicker emotes={emotes} isHost={isHost} canSend={me?.status === 'CONNECTED' || me?.status === 'DISCONNECTED'} />

      {/* Téléphone : onglet « Classement » toujours à portée de pouce, en bas à gauche
          (les emotes sont à droite). Toucher ou tirer vers le haut ouvre le classement. */}
      {!finished && !showBoard && (
        <button
          type="button"
          onClick={() => setShowBoard(true)}
          {...swipe((dy) => dy < -24 && setShowBoard(true))}
          aria-label="Ouvrir le classement"
          className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 z-30 flex min-h-12 touch-none items-center gap-2 rounded-full border border-white/15 bg-black/60 py-1 pr-4 pl-2 text-sm text-white shadow-lg backdrop-blur lg:hidden"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-white/15">
            <TrophyIcon width={18} height={18} />
          </span>
          <span className="flex flex-col items-start leading-tight">
            <span className="text-[11px] tracking-wide text-white/70 uppercase">Classement</span>
            <span className="font-semibold tabular-nums">
              {myEntry ? `${ordinal(myEntry.rank)} · ${myEntry.score} pt${myEntry.score > 1 ? 's' : ''}` : 'Voir'}
            </span>
          </span>
          <ChevronUp />
        </button>
      )}

      {showBoard && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/50" onClick={() => setShowBoard(false)} role="presentation">
          <div
            role="dialog"
            aria-label="Classement"
            className="mc-slide-up max-h-[80dvh] w-full overflow-y-auto rounded-t-3xl bg-bg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Poignée : tirer vers le bas pour refermer. */}
            <div className="sticky top-0 z-10 -mx-4 touch-none bg-bg px-4 pt-2 pb-3" {...swipe((dy) => dy > 40 && setShowBoard(false))}>
              <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-line" />
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Classement</h2>
                <button type="button" className="min-h-11 px-3 text-sm underline" onClick={() => setShowBoard(false)}>
                  Fermer
                </button>
              </div>
            </div>
            <Leaderboard entries={game.leaderboard} players={state.players} meId={session.playerId} />
          </div>
        </div>
      )}
    </div>

    {/* Ordinateur : classement toujours visible à droite (sur téléphone, il s'ouvre en panneau). */}
    {!finished && (
      <aside aria-label="Classement" className="sticky top-6 hidden flex-col gap-3 rounded-2xl border border-line bg-bg/60 p-4 backdrop-blur lg:flex">
        <h2 className="text-lg font-semibold">Classement</h2>
        <Leaderboard entries={game.leaderboard} players={state.players} meId={session.playerId} />
      </aside>
    )}
    </div>
  );
}

/** Geste vertical simple (doigt ou souris) : appelle `onEnd` avec le déplacement vertical. */
function swipe(onEnd: (dy: number) => void) {
  let startY: number | null = null;
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      // Un bouton à l'intérieur de la zone (ex. « Fermer ») garde son comportement normal.
      const inner = (e.target as Element).closest('button');
      if (inner && inner !== e.currentTarget) return;
      startY = e.clientY;
      // Le doigt peut sortir de la zone pendant le geste : on garde la main jusqu'au relâchement.
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerUp: (e: ReactPointerEvent) => {
      if (startY !== null) onEnd(e.clientY - startY);
      startY = null;
    },
    onPointerCancel: () => {
      startY = null;
    },
  };
}

function ChevronUp() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 text-white/70" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 15l6-6 6 6" />
    </svg>
  );
}
