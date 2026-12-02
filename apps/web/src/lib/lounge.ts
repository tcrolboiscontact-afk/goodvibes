import type { LoungeLikeResult, LoungeUpdate, LoungeView } from '@musicover/shared';
import { useEffect, useRef, useState } from 'react';
import { call } from './account.js';

const friend = (userId: string) => `/api/friends/${encodeURIComponent(userId)}/lounge`;

/** « Ma salle » (demande de Tim, 02/12/2026). Le serveur revérifie tout ce qui est envoyé. */
export const loungeApi = {
  mine: () => call<LoungeView>('GET', '/api/lounge'),
  update: (patch: LoungeUpdate) => call<LoungeView>('PUT', '/api/lounge', JSON.stringify(patch), 'application/json'),
  friend: (userId: string) => call<LoungeView>('GET', friend(userId)),
  like: (userId: string, on: boolean) => call<LoungeLikeResult>(on ? 'POST' : 'DELETE', `${friend(userId)}/like`),
};

/**
 * Son d'ambiance : joué en boucle, assez bas, seulement après un geste (règle des navigateurs).
 * Coupé quand l'onglet est caché ou qu'on quitte la page.
 */
export function useAmbient(url: string | null) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  useEffect(() => {
    if (!url) return;
    const a = new Audio();
    a.preload = 'none';
    a.loop = true;
    a.volume = 0.4;
    a.src = url;
    a.addEventListener('playing', () => setStatus('playing'));
    a.addEventListener('pause', () => setStatus('idle'));
    a.addEventListener('error', () => setStatus('error'));
    audio.current = a;
    const onHide = () => document.hidden && a.pause();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      a.pause();
      a.removeAttribute('src');
      a.load();
      audio.current = null;
      setStatus('idle');
    };
  }, [url]);
  function toggle() {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    setStatus('loading');
    a.play().catch(() => setStatus('error'));
  }
  return { status, toggle };
}
