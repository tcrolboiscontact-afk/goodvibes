import { useEffect, useState } from 'react';
import { createMusicKitPlayer, choosePlayerKind } from './musickit.js';
import { createHostPlayer, type HostAudioPlayer } from './player.js';
import type { StoredSession } from './session.js';

/** Lecteur du MDJ : MusicKit si le serveur l'annonce, sinon lecteur audio du navigateur (défaut). */
export function useHostPlayer(code: string, session: StoredSession, enabled: boolean): HostAudioPlayer | null {
  const [player, setPlayer] = useState<HostAudioPlayer | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch('/api/config')
      .then((r) => (r.ok ? (r.json() as Promise<{ musicKit?: boolean }>) : null))
      .catch(() => null)
      .then((cfg) => {
        if (cancelled) return;
        if (choosePlayerKind(cfg) === 'musickit') {
          setPlayer(
            createMusicKitPlayer(async () => {
              const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/apple-music/developer-token`, {
                headers: { authorization: `Bearer ${session.playerId}.${session.token}` },
              });
              if (!res.ok) throw new Error('Jeton Apple Music indisponible');
              return ((await res.json()) as { token: string }).token;
            }),
          );
        } else {
          setPlayer(createHostPlayer());
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code, session, enabled]);
  return player;
}
