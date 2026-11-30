import type { HostPlayback } from '@musicover/shared';
import { AutoplayBlockedError, sharedHostPlayer, type HostAudioPlayer, type PlayResult } from './player.js';

/**
 * Intégration MusicKit JS (phase 4, développement). Chargée UNIQUEMENT sur l'appareil du MDJ,
 * et seulement si le serveur dispose des identifiants Apple (config.musicKit). Sans abonnement ni
 * autorisation de l'utilisateur, MusicKit lit les extraits (~30 s).
 */
const MUSICKIT_SRC = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js';

interface MusicKitInstance {
  setQueue(opts: { song: string; startPlaying?: boolean }): Promise<unknown>;
  play(): Promise<void>;
  stop(): void;
  currentPlaybackDuration: number;
}
interface MusicKitGlobal {
  configure(opts: { developerToken: string; app: { name: string; build: string } }): Promise<MusicKitInstance>;
  getInstance(): MusicKitInstance;
}
declare global {
  interface Window {
    MusicKit?: MusicKitGlobal;
  }
}

export type PlayerKind = 'musickit' | 'html-audio';

/** MusicKit seulement si le serveur l'annonce disponible ; sinon lecteur audio du navigateur (ou démo). */
export function choosePlayerKind(config: { musicKit?: boolean } | null): PlayerKind {
  return config?.musicKit ? 'musickit' : 'html-audio';
}

let loading: Promise<MusicKitGlobal> | null = null;

function loadMusicKit(): Promise<MusicKitGlobal> {
  if (window.MusicKit) return Promise.resolve(window.MusicKit);
  loading ??= new Promise<MusicKitGlobal>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = MUSICKIT_SRC;
    script.async = true;
    script.dataset.webComponents = '';
    document.addEventListener('musickitloaded', () => (window.MusicKit ? resolve(window.MusicKit) : reject(new Error('MusicKit'))), {
      once: true,
    });
    script.onerror = () => reject(new Error('Chargement de MusicKit impossible'));
    document.head.appendChild(script);
  });
  return loading;
}

/** Lecteur MusicKit. En cas d'échec de configuration, se replie sur le lecteur audio du navigateur. */
export function createMusicKitPlayer(fetchDeveloperToken: () => Promise<string>): HostAudioPlayer {
  const fallback = sharedHostPlayer();
  let instance: Promise<MusicKitInstance> | null = null;
  let useFallback = false;

  async function music(): Promise<MusicKitInstance> {
    instance ??= (async () => {
      const mk = await loadMusicKit();
      const developerToken = await fetchDeveloperToken();
      await mk.configure({ developerToken, app: { name: 'Musicover', build: '0.1.0' } });
      return mk.getInstance();
    })();
    return instance;
  }

  return {
    prepare(playback: HostPlayback) {
      fallback.prepare(playback);
    },
    async play(playback: HostPlayback): Promise<PlayResult> {
      if (!useFallback) {
        try {
          const m = await music();
          await m.setQueue({ song: playback.catalogId, startPlaying: false });
          try {
            await m.play();
          } catch (err) {
            if (err instanceof DOMException && err.name === 'NotAllowedError') throw new AutoplayBlockedError();
            throw err;
          }
          const d = m.currentPlaybackDuration > 0 ? Math.round(m.currentPlaybackDuration * 1000) : null;
          return { durationMs: d, simulated: false };
        } catch (err) {
          if (err instanceof AutoplayBlockedError) throw err;
          // MusicKit indisponible (réseau, jeton…) : lecture de l'extrait par le navigateur.
          useFallback = true;
        }
      }
      return fallback.play(playback);
    },
    stop(fadeMs?: number) {
      void instance?.then((m) => m.stop()).catch(() => undefined);
      fallback.stop(fadeMs);
    },
  };
}
