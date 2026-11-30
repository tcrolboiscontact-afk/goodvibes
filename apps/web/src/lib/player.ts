import type { HostPlayback } from '@musicover/shared';

/**
 * Lecteur audio du MDJ (seul appareil qui diffuse la musique).
 * - Extrait Apple (URL https fournie par le catalogue) : lu avec un élément <audio> (développement).
 * - Catalogue de démonstration (fake-preview://) : lecture simulée, sans son.
 * Phase 4 : MusicKit JS remplacera la lecture <audio> derrière cette même interface.
 */
export interface PlayResult {
  /** Durée réelle de l'extrait, mesurée au chargement (ms), si connue. */
  durationMs: number | null;
  simulated: boolean;
}

export interface HostAudioPlayer {
  play(playback: HostPlayback): Promise<PlayResult>;
  stop(): void;
}

/** Erreur levée quand le navigateur exige un geste de l'utilisateur pour lancer le son. */
export class AutoplayBlockedError extends Error {}

export function isPlayableUrl(url: string | null): url is string {
  return !!url && /^https:\/\//.test(url);
}

export function createHostPlayer(): HostAudioPlayer {
  let audio: HTMLAudioElement | null = null;

  function element(): HTMLAudioElement {
    if (!audio) {
      audio = new Audio();
      audio.preload = 'auto';
    }
    return audio;
  }

  return {
    async play(playback) {
      if (!isPlayableUrl(playback.previewUrl)) return { durationMs: null, simulated: true };
      const el = element();
      if (el.src !== playback.previewUrl) el.src = playback.previewUrl;
      el.currentTime = 0;
      try {
        await el.play();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'NotAllowedError') throw new AutoplayBlockedError();
        throw err;
      }
      const d = Number.isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration * 1000) : null;
      return { durationMs: d, simulated: false };
    },
    stop() {
      if (audio) {
        audio.pause();
      }
    },
  };
}
