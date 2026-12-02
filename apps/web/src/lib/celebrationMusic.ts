import { useEffect, useRef, useState } from 'react';
import type { StoredSession } from './session.js';

const TARGET_VOLUME = 0.55;
const FADE_MS = 2000;

interface Track {
  title: string;
  artistName: string;
  previewUrl: string;
  /** Musique de victoire choisie par le champion (pseudo). */
  chosenBy?: string;
}

function fade(el: HTMLAudioElement, to: number, ms: number, done?: () => void): () => void {
  const from = el.volume;
  const steps = 20;
  let i = 0;
  const id = setInterval(() => {
    i++;
    el.volume = Math.max(0, Math.min(1, from + ((to - from) * i) / steps));
    if (i >= steps) {
      clearInterval(id);
      done?.();
    }
  }, ms / steps);
  return () => clearInterval(id);
}

/**
 * Musique de fête de l'écran de fin, sur l'appareil qui diffuse le son uniquement.
 * Extrait Apple choisi au hasard par le serveur ; fondu d'entrée et de sortie, volume réduit.
 * Hors ligne ou sans extrait : rien ne joue.
 */
export function useCelebrationMusic(code: string, session: StoredSession, active: boolean) {
  const [track, setTrack] = useState<Track | null>(null);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const stops: Array<() => void> = [];
    fetch(`/api/rooms/${encodeURIComponent(code)}/celebration`, {
      headers: { authorization: `Bearer ${session.playerId}.${session.token}` },
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ track: Track | null }>) : { track: null }))
      .then(({ track: t }) => {
        if (cancelled || !t) return;
        setTrack(t);
        const el = new Audio(t.previewUrl);
        audioRef.current = el;
        el.volume = 0;
        el.addEventListener('timeupdate', () => {
          // Fondu de sortie avant la fin de l'extrait.
          if (el.duration && el.duration - el.currentTime < FADE_MS / 1000 && !el.dataset.fading) {
            el.dataset.fading = '1';
            stops.push(fade(el, 0, FADE_MS));
          }
        });
        void el
          .play()
          .then(() => stops.push(fade(el, TARGET_VOLUME, FADE_MS)))
          .catch(() => undefined);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      stops.forEach((s) => s());
      const el = audioRef.current;
      if (el) {
        el.pause();
        audioRef.current = null;
      }
    };
  }, [active, code, session]);

  function toggleMute() {
    const el = audioRef.current;
    if (!el) return;
    const next = !muted;
    setMuted(next);
    if (next) fade(el, 0, 500, () => el.pause());
    else {
      void el.play().catch(() => undefined);
      fade(el, TARGET_VOLUME, 800);
    }
  }

  return { track, muted, toggleMute };
}
