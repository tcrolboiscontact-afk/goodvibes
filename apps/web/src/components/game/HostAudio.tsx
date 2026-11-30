import type { AckResponse, HostPlayback, PlaybackEvent, PublicGameState } from '@musicover/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AutoplayBlockedError, createHostPlayer, isPlayableUrl, type HostAudioPlayer } from '../../lib/player.js';
import { Button } from '../ui.js';
import { useRemaining } from './Countdown.js';

interface Props {
  game: PublicGameState;
  playback: HostPlayback | null;
  clockOffset: number;
  sendPlayback: (e: PlaybackEvent) => Promise<AckResponse>;
  player?: HostAudioPlayer;
}

/**
 * Lecture sur l'appareil du MDJ uniquement. Signale au serveur le début de lecture (avec la durée
 * réelle de l'extrait) ou l'échec ; le serveur reste seul maître des échéances.
 */
export function HostAudio({ game, playback, clockOffset, sendPlayback, player }: Props) {
  const audio = useMemo(() => player ?? createHostPlayer(), [player]);
  const requested = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsGesture, setNeedsGesture] = useState(false);

  const listening = game.phase === 'PLAYING' && !game.paused;
  // Clé unique par demande de lecture (change à la reprise ou au redémarrage de la manche).
  const key = playback ? `${playback.roundNumber}:${game.deadlineAt}` : null;
  const simulated = !isPlayableUrl(playback?.previewUrl ?? null);

  const start = useCallback(
    (pb: HostPlayback) => {
      setError(null);
      audio
        .play(pb)
        .then((res) => {
          setNeedsGesture(false);
          return sendPlayback({
            roundNumber: pb.roundNumber,
            event: 'started',
            ...(res.durationMs ? { durationMs: res.durationMs } : {}),
          });
        })
        .catch((err: unknown) => {
          if (err instanceof AutoplayBlockedError) {
            setNeedsGesture(true);
            return;
          }
          setError('Lecture impossible. Tu peux relancer la manche ou passer ce morceau.');
          void sendPlayback({ roundNumber: pb.roundNumber, event: 'error' });
        });
    },
    [audio, sendPlayback],
  );

  useEffect(() => {
    if (!listening || !playback?.shouldPlay || game.playbackStarted || !key || requested.current === key) return;
    requested.current = key;
    start(playback);
  }, [listening, playback, game.playbackStarted, key, start]);

  // Pause, vote, révélation : on coupe le son.
  useEffect(() => {
    if (!listening) audio.stop();
  }, [listening, audio]);
  useEffect(() => () => audio.stop(), [audio]);

  const remaining = useRemaining(listening && game.playbackStarted ? game.deadlineAt : null, clockOffset);
  const total = game.listeningDurationMs ?? 30_000;
  const progress = remaining === null ? 0 : 1 - remaining / total;

  if (game.phase !== 'PLAYING') return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-3" aria-live="polite">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>Lecteur du MDJ{simulated ? ' (démo, sans son)' : ''}</span>
        <span>{game.paused ? 'en pause' : game.playbackStarted ? 'lecture…' : 'démarrage…'}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      {needsGesture && playback && (
        <Button onClick={() => start(playback)}>Activer le son sur cet appareil</Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
