import type { HostPlayback } from '@musicover/shared';

/**
 * Lecteur audio du MDJ (seul appareil qui diffuse la musique).
 * - Extrait Apple (URL https fournie par le catalogue) : lu avec un élément <audio> (développement).
 * - Catalogue de démonstration (fake-preview://) : lecture simulée, sans son.
 * Phase 4 : MusicKit JS peut remplacer la lecture <audio> derrière cette même interface.
 *
 * Garanties : une seule lecture à la fois ; `stop()` coupe aussi une lecture en cours de démarrage ;
 * le préchargement (`prepare`) ne joue jamais de son.
 */
export interface PlayResult {
  /** Durée réelle de l'extrait, mesurée au chargement (ms), si connue. */
  durationMs: number | null;
  simulated: boolean;
}

export interface HostAudioPlayer {
  /** Précharge l'extrait (aucun son). */
  prepare(playback: HostPlayback): void;
  play(playback: HostPlayback): Promise<PlayResult>;
  /** Arrête la lecture, avec un court fondu si `fadeMs` > 0. */
  stop(fadeMs?: number): void;
}

/** Erreur levée quand le navigateur exige un geste de l'utilisateur pour lancer le son. */
export class AutoplayBlockedError extends Error {}
/** La lecture a été annulée (arrêt demandé pendant le démarrage). */
export class PlaybackCancelledError extends Error {}

export function isPlayableUrl(url: string | null): url is string {
  return !!url && /^https:\/\//.test(url);
}

function waitForMetadata(el: HTMLAudioElement, timeoutMs: number): Promise<void> {
  if (Number.isFinite(el.duration) && el.duration > 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(t);
      el.removeEventListener('loadedmetadata', done);
      resolve();
    };
    const t = setTimeout(done, timeoutMs);
    el.addEventListener('loadedmetadata', done);
  });
}

export function createHostPlayer(): HostAudioPlayer {
  let audio: HTMLAudioElement | null = null;
  /** Incrémenté à chaque lecture / arrêt : invalide les démarrages devenus obsolètes. */
  let generation = 0;
  let fadeTimer: ReturnType<typeof setInterval> | null = null;

  function element(): HTMLAudioElement {
    if (!audio) {
      audio = new Audio();
      audio.preload = 'auto';
    }
    return audio;
  }

  function clearFade() {
    if (fadeTimer) clearInterval(fadeTimer);
    fadeTimer = null;
  }

  function hardStop() {
    clearFade();
    if (!audio) return;
    audio.pause();
    audio.volume = 1;
  }

  return {
    prepare(playback) {
      if (!isPlayableUrl(playback.previewUrl)) return;
      const el = element();
      if (el.src !== playback.previewUrl && el.paused) {
        el.src = playback.previewUrl;
        el.load();
      }
    },
    async play(playback) {
      const gen = ++generation;
      hardStop();
      if (!isPlayableUrl(playback.previewUrl)) return { durationMs: null, simulated: true };
      const el = element();
      if (el.src !== playback.previewUrl) el.src = playback.previewUrl;
      el.currentTime = 0;
      el.volume = 1;
      try {
        await el.play();
      } catch (err) {
        if (gen !== generation) throw new PlaybackCancelledError();
        if (err instanceof DOMException && err.name === 'NotAllowedError') throw new AutoplayBlockedError();
        throw err;
      }
      // Arrêt demandé pendant le démarrage : on coupe immédiatement.
      if (gen !== generation) {
        el.pause();
        throw new PlaybackCancelledError();
      }
      await waitForMetadata(el, 1500);
      const d = Number.isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration * 1000) : null;
      return { durationMs: d, simulated: false };
    },
    stop(fadeMs = 0) {
      generation++;
      const el = audio;
      if (!el || el.paused || fadeMs <= 0) {
        hardStop();
        return;
      }
      clearFade();
      const steps = 10;
      let i = 0;
      const start = el.volume;
      fadeTimer = setInterval(() => {
        i++;
        // iOS ignore le volume : la coupure finale garantit l'arrêt.
        el.volume = Math.max(0, start * (1 - i / steps));
        if (i >= steps) hardStop();
      }, fadeMs / steps);
    },
  };
}

/** Lecteur unique par page : un démontage d'écran ne laisse jamais un son orphelin. */
let shared: HostAudioPlayer | null = null;
export function sharedHostPlayer(): HostAudioPlayer {
  shared ??= createHostPlayer();
  return shared;
}
