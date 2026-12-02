import { useEffect, useSyncExternalStore } from 'react';
import { cardAudioUrl } from './online.js';

/**
 * Écoute des cartes de la Collection (demande de Tim, 02/12/2026) : un seul extrait à la fois,
 * lecture / pause. Le son passe par le serveur, qui vérifie que la carte est possédée.
 */
type PreviewState = { trackId: string | null; status: 'idle' | 'loading' | 'playing' | 'paused' | 'error' };

let audio: HTMLAudioElement | null = null;
let state: PreviewState = { trackId: null, status: 'idle' };
const listeners = new Set<() => void>();

function set(next: PreviewState) {
  state = next;
  for (const l of listeners) l();
}

function element(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'none';
  audio.addEventListener('playing', () => set({ ...state, status: 'playing' }));
  audio.addEventListener('pause', () => state.status === 'playing' && set({ ...state, status: 'paused' }));
  audio.addEventListener('ended', () => set({ ...state, status: 'paused' }));
  audio.addEventListener('error', () => state.trackId && set({ ...state, status: 'error' }));
  return audio;
}

export const cardPreview = {
  /** `url` : extrait d'une carte d'un ami (sinon, sa propre carte). */
  toggle(trackId: string, url?: string) {
    const a = element();
    if (state.trackId === trackId && state.status === 'playing') {
      a.pause();
      return;
    }
    if (state.trackId !== trackId) {
      a.src = url ?? cardAudioUrl(trackId);
      set({ trackId, status: 'loading' });
    } else set({ trackId, status: 'loading' });
    a.play().catch(() => set({ trackId, status: 'error' }));
  },
  stop() {
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    set({ trackId: null, status: 'idle' });
  },
};

export function useCardPreview(): PreviewState {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
  // Quitter la page coupe le son.
  useEffect(() => () => cardPreview.stop(), []);
  return snap;
}
