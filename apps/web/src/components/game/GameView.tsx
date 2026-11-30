import { INTERMISSION_DURATION_MS, REVEAL_DURATION_MS, VOTING_DURATION_MS } from '@musicover/shared';
import { useState } from 'react';
import { useHostPlayer } from '../../lib/useHostPlayer.js';
import type { RoomContext } from '../../pages/RoomLayout.js';
import { Artwork } from '../Artwork.js';
import { Card, Notice } from '../ui.js';
import { Countdown } from './Countdown.js';
import { HostAudio } from './HostAudio.js';
import { HostControls } from './HostControls.js';
import { Leaderboard } from './Leaderboard.js';
import { RevealPanel } from './RevealPanel.js';
import { VotePanel } from './VotePanel.js';

/** Écran de partie (téléphone joueur et MDJ). Le classement reste visible en permanence. */
export function GameView({ room }: { room: RoomContext }) {
  const { state, privateState, session, code, isHost, me, socket } = room;
  const [showBoard, setShowBoard] = useState(false);
  const hostPlayer = useHostPlayer(code, session, isHost);
  const game = state?.game;
  if (!state || !game) return null;

  const { clockOffset } = socket;
  const frozen = game.paused ? game.pausedRemainingMs : null;
  const canVote = me?.status === 'CONNECTED' || me?.status === 'DISCONNECTED';

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <span className="text-sm text-muted">
          Manche {game.roundNumber}/{game.totalRounds}
        </span>
        <button
          type="button"
          className="min-h-11 rounded-lg border border-line px-3 text-sm"
          aria-expanded={showBoard}
          onClick={() => setShowBoard((v) => !v)}
        >
          Classement
        </button>
      </header>

      {game.paused && (
        <Notice>
          Partie en pause{isHost ? '' : ' (le MDJ va reprendre)'}. Tout est conservé.
        </Notice>
      )}

      {showBoard ? (
        <Card>
          <Leaderboard entries={game.leaderboard} players={state.players} meId={session.playerId} />
        </Card>
      ) : (
        <Card className="py-2">
          <Leaderboard entries={game.leaderboard} players={state.players} meId={session.playerId} compact deltas={game.reveal?.pointsDelta} />
        </Card>
      )}

      {game.song && (game.phase === 'PLAYING' || game.phase === 'VOTING') && (
        <div className="flex items-center gap-4">
          <Artwork url={game.song.artworkUrl} seed={game.song.title} size={96} alt="Pochette du morceau" />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{game.song.title}</p>
            <p className="truncate text-sm text-muted">{game.song.artistName}</p>
          </div>
        </div>
      )}

      {game.phase === 'PLAYING' && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">À qui appartient cette musique ?</h2>
          {game.playbackStarted ? (
            <Countdown
              deadlineAt={game.deadlineAt}
              clockOffset={clockOffset}
              totalMs={game.listeningDurationMs ?? 30_000}
              label="Écoute"
              frozenMs={frozen}
            />
          ) : (
            <p className="text-sm text-muted">Préparez-vous : l’extrait démarre dans un instant…</p>
          )}
        </div>
      )}

      {game.phase === 'VOTING' && (
        <>
          <Countdown deadlineAt={game.deadlineAt} clockOffset={clockOffset} totalMs={VOTING_DURATION_MS} label="Vote" frozenMs={frozen} />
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
          <p className="text-center text-xs text-muted">
            {game.confirmedVoterIds.length}/{state.players.filter((p) => p.status !== 'EXCLUDED').length} votes confirmés
          </p>
        </>
      )}

      {(game.phase === 'REVEAL' || game.phase === 'INTERMISSION') && game.reveal && (
        <>
          <RevealPanel reveal={game.reveal} players={state.players} meId={session.playerId} />
          {game.phase === 'INTERMISSION' ? (
            <Countdown
              deadlineAt={game.deadlineAt}
              clockOffset={clockOffset}
              totalMs={INTERMISSION_DURATION_MS}
              label="Prochaine manche"
              frozenMs={frozen}
            />
          ) : (
            <Countdown deadlineAt={game.deadlineAt} clockOffset={clockOffset} totalMs={REVEAL_DURATION_MS} label="Révélation" frozenMs={frozen} />
          )}
        </>
      )}

      {game.phase === 'FINISHED' && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Partie terminée !</h2>
          <Leaderboard entries={game.leaderboard} players={state.players} meId={session.playerId} />
        </Card>
      )}

      {/* Toujours monté pendant la partie : coupe le son dès que la phase change. */}
      {isHost && (
        <HostAudio
          game={game}
          playback={privateState?.hostPlayback ?? null}
          clockOffset={clockOffset}
          sendPlayback={socket.sendPlayback}
          player={hostPlayer ?? undefined}
        />
      )}

      {isHost && <HostControls code={code} session={session} game={game} players={state.players} />}
    </div>
  );
}
