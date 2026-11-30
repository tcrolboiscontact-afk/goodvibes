import { ANNOUNCE_DURATION_MS, type AckResponse, type HostPlayback, type PlaybackEvent, type PublicGameState } from '@musicover/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AutoplayBlockedError,
  PlaybackCancelledError,
  isPlayableUrl,
  sharedHostPlayer,
  type HostAudioPlayer,
} from '../../lib/player.js';
import { Button } from '../ui.js';
import { useRemaining } from './Countdown.js';

interface Props {
  game: PublicGameState;
  playback: HostPlayback | null;
  clockOffset: number;
  sendPlayback: (e: PlaybackEvent) => Promise<AckResponse>;
  player?: HostAudioPlayer;
  /** Affichage minimal (écran principal) : barre de progression seule. */
  compact?: boolean;
}

/** Fondu de sortie à la fin de l'écoute. */
const FADE_OUT_MS = 1000;

/**
 * Lecture sur l'appareil du MDJ uniquement.
 * 1. Annonce (~3 s) : préchargement de l'extrait, la pochette s'affiche partout.
 * 2. Lecture, puis signal au serveur (avec la durée réelle) : l'échéance part du démarrage réel.
 * 3. Arrêt avec fondu à l'échéance locale, et arrêt net dès que la phase n'est plus l'écoute.
 * Ce composant reste monté pendant toute la partie : aucun son ne survit à un changement d'écran.
 */
export function HostAudio({ game, playback, clockOffset, sendPlayback, player, compact }: Props) {
  const audio = player ?? sharedHostPlayer();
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
          if (err instanceof PlaybackCancelledError) return;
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

  // Annonce puis lecture. La référence évite de relancer l'effet à chaque nouvel état reçu.
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const shouldPlay = !!playback?.shouldPlay;
  useEffect(() => {
    const pb = playbackRef.current;
    if (!listening || !shouldPlay || game.playbackStarted || !key || !pb || requested.current === key) return;
    requested.current = key;
    audio.prepare(pb);
    let fired = false;
    const t = setTimeout(() => {
      fired = true;
      start(playbackRef.current ?? pb);
    }, ANNOUNCE_DURATION_MS);
    return () => {
      clearTimeout(t);
      if (!fired) requested.current = null;
    };
  }, [listening, shouldPlay, game.playbackStarted, key, start, audio]);

  // Hors écoute (vote, révélation, transition, pause) : silence immédiat.
  useEffect(() => {
    if (!listening) audio.stop();
  }, [listening, audio]);

  // Fin de l'écoute : fondu de sortie calé sur l'échéance serveur.
  useEffect(() => {
    if (!listening || !game.playbackStarted || !game.deadlineAt) return;
    const ms = Date.parse(game.deadlineAt) - (Date.now() + clockOffset) - FADE_OUT_MS;
    const t = setTimeout(() => audio.stop(FADE_OUT_MS), Math.max(0, ms));
    return () => clearTimeout(t);
  }, [listening, game.playbackStarted, game.deadlineAt, clockOffset, audio]);

  useEffect(() => () => audio.stop(), [audio]);

  const remaining = useRemaining(listening && game.playbackStarted ? game.deadlineAt : null, clockOffset);
  const total = game.listeningDurationMs ?? 30_000;
  const progress = remaining === null ? 0 : 1 - remaining / total;

  if (game.phase !== 'PLAYING' && !needsGesture) return null;
  return (
    <div className={`flex flex-col gap-2 ${compact ? '' : 'rounded-xl border border-line p-3'}`} aria-live="polite">
      {!compact && (
        <div className="flex items-center justify-between text-xs text-muted">
          <span>Lecteur du MDJ{simulated ? ' (démo, sans son)' : ''}</span>
          <span>{game.paused ? 'en pause' : game.playbackStarted ? 'lecture…' : 'préparation…'}</span>
        </div>
      )}
      {game.phase === 'PLAYING' && (
        <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {needsGesture && playback && <Button onClick={() => start(playback)}>Activer le son sur cet appareil</Button>}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
