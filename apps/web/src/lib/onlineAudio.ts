import type { OnlineRoomState } from '@musicover/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const MUTE_KEY = 'goodvibes.online.muted';

/**
 * Son du mode en ligne : deux lecteurs en alternance. Pendant la pause, le morceau révélé
 * continue et le suivant se charge dans l'autre lecteur ; au départ de l'extrait, la lecture est
 * calée sur l'horloge du serveur (tous les joueurs entendent la même chose au même moment).
 */
export function useOnlineAudio(state: OnlineRoomState | null, clockOffset: number) {
  const players = useRef<HTMLAudioElement[]>([]);
  const loaded = useRef<Array<string | null>>([null, null]);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [blocked, setBlocked] = useState(false);

  const el = useCallback((i: number) => {
    if (!players.current[i]) {
      const a = new Audio();
      a.preload = 'auto';
      players.current[i] = a;
    }
    return players.current[i]!;
  }, []);

  /** À appeler pendant un clic : les navigateurs mobiles n'autorisent le son qu'après un geste. */
  const unlock = useCallback(() => {
    for (const i of [0, 1]) {
      const a = el(i);
      if (!a.paused) continue;
      a.src = SILENCE;
      loaded.current[i] = null;
      a.play()
        .then(() => a.pause())
        .catch(() => undefined);
    }
    setBlocked(false);
  }, [el]);

  const load = useCallback(
    (i: number, url: string) => {
      if (loaded.current[i] === url) return;
      const a = el(i);
      a.pause();
      a.src = url;
      a.load();
      loaded.current[i] = url;
    },
    [el],
  );

  const phase = state?.phase;
  const round = state?.roundNumber ?? 0;
  const audioUrl = state?.audioUrl ?? null;
  const nextUrl = state?.nextAudioUrl ?? null;
  const startedAt = state?.playingStartedAt ?? null;

  // Préchargement du morceau suivant dans l'autre lecteur.
  useEffect(() => {
    if (!nextUrl) return;
    const nextIndex = (phase === 'intro' ? 1 : round + 1) % 2;
    load(nextIndex, nextUrl);
  }, [nextUrl, phase, round, load]);

  // Lecture calée sur le serveur.
  useEffect(() => {
    if (phase !== 'playing' || !audioUrl || !startedAt) return;
    const i = round % 2;
    el((i + 1) % 2).pause();
    load(i, audioUrl);
    const a = el(i);
    a.muted = muted;
    const offset = Math.max(0, (Date.now() + clockOffset - new Date(startedAt).getTime()) / 1000);
    const start = () => {
      try {
        if (Math.abs(a.currentTime - offset) > 0.4) a.currentTime = offset;
      } catch {
        /* métadonnées pas encore chargées */
      }
      a.play()
        .then(() => setBlocked(false))
        .catch(() => setBlocked(true));
    };
    if (a.readyState >= 1) start();
    else a.addEventListener('loadedmetadata', start, { once: true });
    return () => a.removeEventListener('loadedmetadata', start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, audioUrl, startedAt, round]);

  useEffect(() => {
    for (const a of players.current) a.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* stockage indisponible */
    }
  }, [muted]);

  // Fin de partie ou sortie : silence.
  useEffect(() => {
    if (!state || phase === 'finished' || phase === 'lobby') for (const a of players.current) a.pause();
  }, [state, phase]);
  useEffect(() => () => players.current.forEach((a) => a.pause()), []);

  const retry = useCallback(() => {
    const a = players.current[round % 2];
    a?.play()
      .then(() => setBlocked(false))
      .catch(() => setBlocked(true));
  }, [round]);

  return { unlock, muted, setMuted, blocked, retry };
}
