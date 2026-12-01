import type { PhonePlayback } from '@musicover/shared';
import { useEffect, useRef, useState } from 'react';
import { isPlayableUrl } from '../../lib/player.js';
import { SpeakerIcon, SpeakerOffIcon } from './icons.js';

const MUTE_KEY = 'musicover.phoneAudio.muted';
/** Écart toléré avec le téléphone du MDJ avant de recaler la lecture. */
const MAX_DRIFT_S = 0.3;
/** WAV silencieux minimal : sert à débloquer le son au premier toucher (iOS, Chrome). */
const SILENCE =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Mode téléphones seuls (demande de Tim, 01/12/2026) : le téléphone d'un joueur joue aussi
 * l'extrait, calé sur le démarrage réel chez le MDJ (horloge serveur). Le MDJ garde la main :
 * rien ne joue tant qu'il n'a pas lancé, et tout s'arrête dès que l'écoute se termine ou en pause.
 * Chaque joueur peut couper le son de son téléphone (préférence gardée sur l'appareil).
 */
export function PhoneAudio({
  playback,
  paused,
  clockOffset,
}: {
  playback: PhonePlayback | null;
  paused: boolean;
  clockOffset: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [muted, setMuted] = useState(readMuted);
  const [needsGesture, setNeedsGesture] = useState(false);
  /** Incrémenté après un déblocage manuel : relance la synchronisation. */
  const [retry, setRetry] = useState(0);

  function element(): HTMLAudioElement {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.preload = 'auto';
    }
    return audioRef.current;
  }

  // Déblocage du son au premier toucher sur la page (les navigateurs mobiles l'exigent).
  useEffect(() => {
    const unlock = () => {
      const el = element();
      if (!el.paused) return;
      if (!el.src) el.src = SILENCE;
      el.muted = true;
      el.play()
        .then(() => {
          if (!playingRef.current) el.pause();
        })
        .catch(() => undefined)
        .finally(() => {
          el.muted = false;
        });
    };
    document.addEventListener('pointerdown', unlock, { once: true });
    return () => document.removeEventListener('pointerdown', unlock);
  }, []);

  const url = playback && isPlayableUrl(playback.previewUrl) ? playback.previewUrl : null;
  const startedAt = playback?.startedAt ?? null;
  const shouldPlay = !!url && !!startedAt && !paused && !muted;
  const playingRef = useRef(shouldPlay);
  playingRef.current = shouldPlay;

  useEffect(() => {
    const el = element();
    if (!url) {
      el.pause();
      return;
    }
    if (el.src !== url) {
      el.src = url;
      el.load();
    }
    if (!shouldPlay || !startedAt) {
      el.pause();
      return;
    }
    const expected = () => (Date.now() + clockOffset - Date.parse(startedAt)) / 1000;
    const sync = () => {
      const target = expected();
      if (Number.isFinite(el.duration) && target >= el.duration) return el.pause();
      if (Math.abs(el.currentTime - target) > MAX_DRIFT_S) el.currentTime = Math.max(0, target);
    };
    let cancelled = false;
    sync();
    el.play()
      .then(() => {
        if (cancelled) return el.pause();
        setNeedsGesture(false);
        sync();
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError') setNeedsGesture(true);
      });
    el.addEventListener('loadedmetadata', sync);
    return () => {
      cancelled = true;
      el.removeEventListener('loadedmetadata', sync);
      el.pause();
    };
  }, [url, startedAt, shouldPlay, clockOffset, retry]);

  useEffect(() => () => audioRef.current?.pause(), []);

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    try {
      if (next) localStorage.setItem(MUTE_KEY, '1');
      else localStorage.removeItem(MUTE_KEY);
    } catch {
      /* stockage indisponible : préférence non gardée */
    }
  }

  if (!playback) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
      {needsGesture && !muted && (
        <button
          type="button"
          onClick={() => {
            // Lancement dans le geste lui-même (exigé par iOS), puis recalage sur le MDJ.
            element()
              .play()
              .then(() => {
                setNeedsGesture(false);
                setRetry((r) => r + 1);
              })
              .catch(() => undefined);
          }}
          className="min-h-11 rounded-full bg-fg px-4 font-medium text-bg"
        >
          Activer le son
        </button>
      )}
      <button
        type="button"
        onClick={toggleMute}
        aria-pressed={muted}
        className="flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-muted"
      >
        {muted ? <SpeakerOffIcon width={16} height={16} /> : <SpeakerIcon width={16} height={16} />}
        {muted ? 'Son coupé' : 'Couper le son'}
      </button>
    </div>
  );
}
